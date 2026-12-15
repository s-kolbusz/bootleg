/**
 * The whole pipeline (read Takeout → extract → adapter → build), independent
 * of where it runs: inside the Web Worker, inline in tests, or in a Node
 * script. Keeps the extraction result so a recompute never re-reads the file.
 */
import type { WrappedDataset } from "../../types/wrapped";
import type { ArtistInfo, EnrichApi, TrackInfo } from "../enrich/api";
import { createEnricher, enrichmentSoFar, type Enrichment, type EnrichState, type EnricherDeps } from "../enrich/client";
import { inlineImages, type FetchImage } from "../enrich/images";
import { loadEnrichment } from "../enrich/store";
import type { KvStore } from "../extract/store";
import { toPlayEvents } from "../extract/adapter";
import { suspectChannels, yearChoices, type SuspectChannel, type YearChoice } from "../extract/choices";
import { completeSaved, extract, knownDurationsOf, retime, withSummaryYear } from "../extract/extract";
import type { OEmbedFetch } from "../extract/saved";
import { loadExtract, saveExtract } from "../extract/store";
import type { ExtractResult } from "../extract/types";
import { buildDataset } from "./build";
import { historyEventsOf, historySearchesOf } from "../cards/history";
import { TakeoutError } from "./errors";
import { ingestTakeout } from "./ingest";
import type { NamedBlob } from "./zip";

export type ParseStage = "unzip" | "read" | "compute" | "done";
export interface ParseProgress {
  stage: ParseStage;
  /** 0..1 overall */
  pct: number;
  events?: number;
}

export interface SessionInfo {
  year: number;
  ytmPlays: number;
  regularYtPlays: number;
  sourceFiles: string[];
  historyEntriesFound: number;
  coverage: { firstDate: string; lastDate: string; monthsInYear: number };
  /** Video entries whose date could not be read (dropped). */
  unparsedDates: number;
}

/** What the "Customize" panel can change in a kept result. */
export interface Choices {
  /** The summary year now shown. */
  year: number;
  years: YearChoice[];
  channels: SuspectChannel[];
  /** createdAt of the kept extraction (the meta.extract_id of datasets built from it). */
  extractId?: string;
}

/** Cards after a year switch or an exclusion change. */
export interface Changed {
  dataset: WrappedDataset;
  regularYtPlays: number;
  choices: Choices;
}

const SPAN = { unzip: [0, 0.1], read: [0.1, 0.8], compute: [0.8, 1] } as const;
/** Order of the extraction stages inside "compute". */
const EXTRACT_STAGES = ["music", "artists", "timing", "saved", "searches", "save"];

function deviceZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** What enrichment needs; null = this engine never enriches (tests of parsing, Node scripts). */
export interface EnrichEnv {
  api: EnrichApi;
  kv: KvStore;
  fetchImage: FetchImage;
  batch?: EnricherDeps["batch"];
  /** The memory snapshot; the page origin must be given in a blob: worker (see takeout.worker.ts). */
  snapshot?: EnricherDeps["snapshot"];
}

export interface EnrichRunOptions {
  includeRegularYt: boolean;
  /** The settings toggle: off = not a single request to /api/enrich. Default on. */
  enabled?: boolean;
  signal?: AbortSignal;
}

/** resume() only: the upload the saved result came from (meta.extract_id). */
export interface ResumeOptions extends EnrichRunOptions {
  extractId?: string;
}

interface ExtractStoreLike {
  saveExtract: (r: ExtractResult) => Promise<void>;
  loadExtract: () => Promise<ExtractResult | null>;
}

/** The whole history with kinds, loops and intent, for the new cards (spec etap 3, batches 1 and 2). */
const historyOf = (r: ExtractResult, includeRegularYt: boolean) => ({
  events: historyEventsOf(r, { includeRegularYt }),
  monthsWithData: r.monthsWithData,
  searches: historySearchesOf(r),
});

function infoOf(result: ExtractResult, built: ReturnType<typeof buildDataset>, historyEntriesFound: number): SessionInfo {
  return {
    year: built.dataset.meta.year,
    ytmPlays: built.ytmPlays,
    regularYtPlays: built.regularYtPlays,
    sourceFiles: result.sources.filter((s) => s.role === "watch").map((s) => s.name),
    historyEntriesFound,
    coverage: built.coverage,
    unparsedDates: result.report.skipped.badDate,
  };
}

export class TakeoutEngine {
  private result: ExtractResult | null = null;
  private year: number | null = null;
  private enrichment: Omit<Enrichment, "result"> | null = null;
  private onDataset: ((d: WrappedDataset) => void) | null = null;
  /** The enrichment run going on, stopped by a year switch. */
  private enrichRun: AbortController | null = null;
  /** Bumped by a year switch: a run started before it must not bring the old year back. */
  private yearGen = 0;

  /** `oembed`: titles of saved, never played videos; the worker passes the browser fetcher. */
  constructor(
    private readonly store: ExtractStoreLike = { saveExtract, loadExtract },
    private readonly oembed: OEmbedFetch | null = null,
    private readonly enrichEnv: EnrichEnv | null = null
  ) {}

  /**
   * Background saves only replace this engine's own stored result: after
   * "Delete my data" or a newer upload, the stored result is gone or newer.
   */
  private async saveIfStillOurs(r: ExtractResult): Promise<void> {
    try {
      const stored = await this.store.loadExtract();
      if (stored?.createdAt !== r.createdAt) return;
      await this.store.saveExtract(r);
    } catch {
      /* no IndexedDB */
    }
  }

  async parse(
    files: NamedBlob[],
    opts: { onProgress?: (p: ParseProgress) => void; signal?: AbortSignal } = {}
  ): Promise<{ dataset: WrappedDataset; info: SessionInfo }> {
    const { onProgress, signal } = opts;
    const ingested = await ingestTakeout(files, {
      signal,
      onProgress: (p) => {
        const [a, b] = SPAN[p.stage];
        onProgress?.({ stage: p.stage, pct: a + (b - a) * p.fraction });
      },
    });
    if (signal?.aborted) throw new TakeoutError("aborted", "Aborted");

    const [c0, c1] = SPAN.compute;
    const computePct = (stage: string, f: number) => {
      const i = Math.max(0, EXTRACT_STAGES.indexOf(stage));
      return c0 + ((c1 - c0) * 0.9 * (i + Math.min(1, f))) / EXTRACT_STAGES.length;
    };
    let last: number = c0;
    const report = (stage: string, f: number) => {
      last = Math.max(last, computePct(stage, f));
      onProgress?.({ stage: "compute", pct: last });
    };
    report("music", 0);
    const result = await extract(ingested, { deviceZone: deviceZone(), signal, onProgress: report });
    if (result.report.tooLittleMusic) {
      throw new TakeoutError("too-few-plays", `Only a few plays in ${result.summaryYear}`);
    }
    const events = toPlayEvents(result, null, { includeRegularYt: true });
    const built = buildDataset(events, { includeRegularYt: true, year: result.summaryYear, history: historyOf(result, true), extractId: result.createdAt });
    if (signal?.aborted) throw new TakeoutError("aborted", "Aborted");
    // stored only once the cards exist, so a failed or cancelled upload never replaces the kept result
    report("save", 0);
    await this.store.saveExtract(result).catch(() => {
      /* private mode or no IndexedDB: the cards still work, they just won't survive a reload */
    });
    report("save", 1);
    this.result = result;
    this.year = built.dataset.meta.year;
    onProgress?.({ stage: "done", pct: 1, events: events.length });

    return { dataset: built.dataset, info: infoOf(result, built, ingested.watch.length) };
  }

  /**
   * The stored extract as if just parsed (no enrichment applied): for a tab
   * closed while enrichment waited, before any cards were kept. null = nothing stored.
   */
  async load(): Promise<{ dataset: WrappedDataset; info: SessionInfo } | null> {
    const result = await this.store.loadExtract().catch(() => null);
    if (!result) return null;
    const built = buildDataset(toPlayEvents(result, null, { includeRegularYt: true }), {
      includeRegularYt: true,
      year: result.summaryYear,
      history: historyOf(result, true),
      extractId: result.createdAt,
    });
    this.result = result;
    this.year = built.dataset.meta.year;
    this.enrichment = null;
    return { dataset: built.dataset, info: infoOf(result, built, result.sources.filter((s) => s.role === "watch").reduce((n, s) => n + s.entries, 0)) };
  }

  /**
   * Titles of saved but never played videos from oEmbed, after the cards are
   * shown. Progress is stored at most once a minute; nothing here changes the cards.
   */
  async completeSaved(signal?: AbortSignal): Promise<void> {
    const r = this.result;
    if (!this.oembed || !r || !r.saved.some((s) => !s.played && !s.title)) return;
    const done = await completeSaved(r, this.oembed, {
      signal,
      onCheckpoint: (partial) => {
        const cur = this.result;
        return cur?.createdAt === r.createdAt ? this.saveIfStillOurs({ ...cur, saved: partial.saved }) : undefined;
      },
    });
    // enrichment may have replaced the result of the same upload meanwhile: keep its lengths too
    const cur = this.result;
    if (cur?.createdAt !== r.createdAt) return;
    this.result = cur === r ? done : withTitles(cur, done);
    await this.saveIfStillOurs(this.result);
  }

  /** Rebuild for the same year from the kept result (so the toggle never switches years). */
  async recompute(opts: { includeRegularYt: boolean }): Promise<WrappedDataset> {
    if (!this.result || this.year === null) throw new TakeoutError("read-failed", "Nothing parsed yet");
    return this.datasetFrom(this.result, this.enrichment, opts.includeRegularYt);
  }

  /** Cards from a result plus the shared-memory answers, with photos inlined. */
  private async datasetFrom(result: ExtractResult, e: Omit<Enrichment, "result"> | null, includeRegularYt: boolean): Promise<WrappedDataset> {
    const nameOf = new Map(result.artists.map((a) => [a.key, a.name]));
    const artistInfo = e ? new Map<string, ArtistInfo>(Object.values(e.artists).map((i) => [nameOf.get(i.key) ?? i.name, i])) : undefined;
    const tracks = e
      ? new Map<string, TrackInfo>(Object.values(e.tracks).map((t) => [`${nameOf.get(t.artistKey) ?? t.artistKey}\u0000${t.title}`, t]))
      : undefined;
    const ds = buildDataset(toPlayEvents(result, null, { includeRegularYt }), {
      includeRegularYt,
      year: this.year ?? result.summaryYear,
      artistInfo,
      tracks,
      history: historyOf(result, includeRegularYt),
      extractId: result.createdAt,
    }).dataset;
    return this.enrichEnv && e ? inlineImages(ds, this.enrichEnv.fetchImage) : ds;
  }

  /**
   * Ask the shared memory (spec W10). `onDataset` gets the cards when every
   * queue is settled; a limit or an error ends the run with only the state,
   * and "show now" (showNow) gives partial cards meanwhile.
   */
  async enrich(onState: (s: EnrichState) => void, onDataset: (d: WrappedDataset) => void, opts: EnrichRunOptions): Promise<void> {
    const env = this.enrichEnv;
    const r = this.result;
    if (!env || !r || opts.enabled === false) return;
    this.onDataset = onDataset;
    const gen = this.yearGen;
    const ac = new AbortController();
    this.enrichRun = ac;
    opts.signal?.addEventListener("abort", () => ac.abort(), { once: true });
    let last: EnrichState["phase"] | null = null;
    const enricher = createEnricher({ api: env.api, store: env.kv, rnd: Math.random, now: Date.now, batch: env.batch, snapshot: env.snapshot });
    const done = await enricher.run(
      r,
      (s) => {
        last = s.phase;
        onState(s);
      },
      ac.signal
    ).finally(() => {
      if (this.enrichRun === ac) this.enrichRun = null;
    });
    // the saved videos' titles (completeSaved) may have arrived for the same upload meanwhile: keep them
    const cur = this.result;
    if (cur?.createdAt !== r.createdAt || this.yearGen !== gen) return;
    // so may channel exclusions made in the panel
    const result = { ...(cur === r ? done.result : withTitles(done.result, cur)), exclusions: cur.exclusions };
    this.enrichment = done;
    this.result = result;
    await this.saveIfStillOurs(result);
    if (last === "done") onDataset(await this.datasetFrom(result, done, opts.includeRegularYt));
  }

  /** "Show now with a partial analysis": cards from what the saved progress has, while the run goes on. */
  async showNow(opts: { includeRegularYt: boolean }): Promise<WrappedDataset | null> {
    const env = this.enrichEnv;
    if (!env || !this.result) return null;
    const e = await enrichmentSoFar(env.kv, this.result);
    const ds = await this.datasetFrom(e.result, e, opts.includeRegularYt);
    this.onDataset?.(ds);
    return ds;
  }

  /**
   * App opened with a kept result: continue an unfinished enrichment, or
   * re-fetch genres when the taxonomy changed. Returns whether it ran.
   */
  async resume(onState: (s: EnrichState) => void, onDataset: (d: WrappedDataset) => void, opts: ResumeOptions): Promise<boolean> {
    const env = this.enrichEnv;
    if (!env || opts.enabled === false) return false;
    if (!this.result) {
      this.result = await this.store.loadExtract().catch(() => null);
      if (!this.result) return false;
      this.year = this.result.summaryYear;
    }
    // the saved result came from another upload (a failed saveExtract leaves the previous one's):
    // its cards must not be replaced by that upload's
    if (opts.extractId && opts.extractId !== this.result.createdAt) return false;
    const saved = await loadEnrichment(env.kv, this.result.createdAt);
    if (saved) this.enrichment = saved;
    if (saved?.complete) {
      const known = await env.api.known().catch(() => null);
      if (!known || known.taxonomyVersion === saved.taxonomyVersion) return false;
    }
    await this.enrich(onState, onDataset, opts);
    return true;
  }

  /** The kept result, loaded from the store when this engine has none yet (after a reload). */
  private async kept(): Promise<ExtractResult | null> {
    if (this.result) return this.result;
    const result = await this.store.loadExtract().catch(() => null);
    if (!result || this.result) return this.result ?? result;
    this.result = result;
    this.year = result.summaryYear;
    if (this.enrichEnv) {
      const saved = await loadEnrichment(this.enrichEnv.kv, result.createdAt).catch(() => null);
      if (saved && !this.enrichment) this.enrichment = saved;
    }
    return result;
  }

  /**
   * The kept result as stored now, before an edit: another worker (a run
   * resumed at app start) may have stored lengths and photos after this one
   * loaded its copy. A stored result of another upload is never taken.
   */
  private async fresh(): Promise<ExtractResult | null> {
    const r = await this.kept();
    if (!r) return null;
    const stored = await this.store.loadExtract().catch(() => null);
    if (!stored || stored.createdAt !== r.createdAt) return r;
    this.result = stored;
    this.year = stored.summaryYear;
    if (this.enrichEnv) {
      const saved = await loadEnrichment(this.enrichEnv.kv, stored.createdAt).catch(() => null);
      if (saved) this.enrichment = saved;
    }
    return stored;
  }

  private choicesOf(r: ExtractResult): Choices {
    const year = this.year ?? r.summaryYear;
    return { year, years: yearChoices(r), channels: suspectChannels(r, year), extractId: r.createdAt };
  }

  /** Years and suspect channels of the kept result; null = nothing that can be loaded (a new upload is needed). */
  async choices(): Promise<Choices | null> {
    const r = await this.kept();
    return r ? this.choicesOf(r) : null;
  }

  private async changed(r: ExtractResult, includeRegularYt: boolean): Promise<Changed> {
    await this.saveIfStillOurs(r);
    const year = this.year ?? r.summaryYear;
    const regularYtPlays = buildDataset(toPlayEvents(r, null, { includeRegularYt: true }), { includeRegularYt: true, year }).regularYtPlays;
    return { dataset: await this.datasetFrom(r, this.enrichment, includeRegularYt), regularYtPlays, choices: this.choicesOf(r) };
  }

  /**
   * Summarise another year. Stops an enrichment run of the old year; the
   * caller starts a new one (enrich) for the new year's artists.
   */
  async setYear(year: number, opts: { includeRegularYt: boolean }): Promise<Changed> {
    const r = await this.fresh();
    if (!r) throw new TakeoutError("read-failed", "Nothing stored");
    if (!yearChoices(r).some((y) => y.year === year)) throw new TakeoutError("too-few-plays", `Only a few plays in ${year}`);
    this.yearGen++;
    this.enrichRun?.abort();
    const next = withSummaryYear(r, year);
    this.result = next;
    this.year = year;
    return this.changed(next, opts.includeRegularYt);
  }

  /** One-click channel exclusions (by channel ID); the whole list replaces the stored one. */
  async setExclusions(channels: string[], opts: { includeRegularYt: boolean }): Promise<Changed> {
    const r = await this.fresh();
    if (!r) throw new TakeoutError("read-failed", "Nothing stored");
    const next = { ...r, exclusions: { channels: [...new Set(channels)] } };
    this.result = next;
    return this.changed(next, opts.includeRegularYt);
  }

  dispose() {
    this.result = null;
  }
}

/**
 * `base` with the saved videos' titles and the artists they brought from
 * `titled`, a result of the same upload (completeSaved only fills `saved`
 * and appends to `artists`), timed with the lengths `base` already has.
 */
function withTitles(base: ExtractResult, titled: ExtractResult): ExtractResult {
  return retime({ ...base, artists: titled.artists, saved: titled.saved }, knownDurationsOf(base));
}
