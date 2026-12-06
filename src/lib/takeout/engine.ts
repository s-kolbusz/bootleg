/**
 * The whole pipeline (read Takeout → extract → adapter → build), independent
 * of where it runs: inside the Web Worker, inline in tests, or in a Node
 * script. Keeps the extraction result so a recompute never re-reads the file.
 */
import type { WrappedDataset } from "../../types/wrapped";
import { toPlayEvents } from "../extract/adapter";
import { completeSaved, extract } from "../extract/extract";
import type { OEmbedFetch } from "../extract/saved";
import { loadExtract, saveExtract } from "../extract/store";
import type { ExtractResult } from "../extract/types";
import { buildDataset } from "./build";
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

interface ExtractStoreLike {
  saveExtract: (r: ExtractResult) => Promise<void>;
  loadExtract: () => Promise<ExtractResult | null>;
}

export class TakeoutEngine {
  private result: ExtractResult | null = null;
  private year: number | null = null;

  /** `oembed`: titles of saved, never played videos; the worker passes the browser fetcher. */
  constructor(
    private readonly store: ExtractStoreLike = { saveExtract, loadExtract },
    private readonly oembed: OEmbedFetch | null = null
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
    const built = buildDataset(events, { includeRegularYt: true, year: result.summaryYear });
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

    return {
      dataset: built.dataset,
      info: {
        year: built.dataset.meta.year,
        ytmPlays: built.ytmPlays,
        regularYtPlays: built.regularYtPlays,
        sourceFiles: result.sources.filter((s) => s.role === "watch").map((s) => s.name),
        historyEntriesFound: ingested.watch.length,
        coverage: built.coverage,
        unparsedDates: result.report.skipped.badDate,
      },
    };
  }

  /**
   * Titles of saved but never played videos from oEmbed, after the cards are
   * shown. Progress is stored every 25 items; nothing here changes the cards.
   */
  async completeSaved(signal?: AbortSignal): Promise<void> {
    const r = this.result;
    if (!this.oembed || !r || !r.saved.some((s) => !s.played && !s.title)) return;
    const done = await completeSaved(r, this.oembed, {
      signal,
      onCheckpoint: (partial) => this.saveIfStillOurs(partial),
    });
    if (this.result !== r) return;
    this.result = done;
    await this.saveIfStillOurs(done);
  }

  /** Rebuild for the same year from the kept result (so the toggle never switches years). */
  recompute(opts: { includeRegularYt: boolean }): WrappedDataset {
    if (!this.result || this.year === null) throw new TakeoutError("read-failed", "Nothing parsed yet");
    return buildDataset(toPlayEvents(this.result, null, opts), { includeRegularYt: opts.includeRegularYt, year: this.year }).dataset;
  }

  dispose() {
    this.result = null;
  }
}
