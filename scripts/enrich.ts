/**
 * Seeding the shared memory and the acceptance report (spec W11, W13; plan task 9):
 *   pnpm enrich seed <result.json> --api <url>
 *   pnpm enrich report <result.json> --api <url> [--golden wrapped.json] --out raport.md [--compare other.json]
 * `seed` sends everything with ADMIN_TOKEN (env or ~/.config/bootleg/env), no decoys.
 * `report` runs the real browser client in Node and writes the W13 measures,
 * a .json of them, top50-media.csv and longforms-loops.csv next to --out.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { performance } from "node:perf_hooks";
import { ARTIST_CITY, ARTIST_GRANULAR_GENRES, ARTIST_MICROGENRES } from "../worker/taxonomy/data";
import { httpApi, type ArtistItem, type EnrichApi } from "../src/lib/enrich/api";
import { chunk, trackKey, trackWork } from "../src/lib/enrich/batches";
import { createEnricher, type EnrichState, type Enrichment } from "../src/lib/enrich/client";
import { loadSnapshot, type Snapshot } from "../src/lib/enrich/snapshot";
import { artistKey } from "../src/lib/extract/artist";
import { createMemoryStore } from "../src/lib/extract/store";
import { localParts } from "../src/lib/extract/time";
import type { ExtractResult } from "../src/lib/extract/types";
import { rank } from "./extract";

const ADMIN_BATCH = 1000;
const SITE_ORIGIN = "https://bootleg.kolbusz.xyz";

export interface Deps {
  api?: EnrichApi;
  sleep?: (ms: number) => Promise<void>;
  log?: (s: string) => void;
  snapshot?: () => Promise<Snapshot>;
}

interface Args {
  cmd: "seed" | "report";
  result: string;
  api: string;
  golden?: string;
  out: string;
  compare?: string;
}

const USAGE = "usage: pnpm enrich seed <result.json> --api <url> | pnpm enrich report <result.json> --api <url> [--golden wrapped.json] --out raport.md [--compare inny.json]";

function parseArgs(argv: string[]): Args {
  const [cmd, ...rest] = argv;
  if (cmd !== "seed" && cmd !== "report") throw new Error(USAGE);
  const a: Partial<Args> = { cmd, out: "raport-wzbogacania.md" };
  for (let i = 0; i < rest.length; i++) {
    const x = rest[i];
    if (x === "--api") a.api = rest[++i];
    else if (x === "--golden") a.golden = rest[++i];
    else if (x === "--out") a.out = rest[++i];
    else if (x === "--compare") a.compare = rest[++i];
    else a.result = x;
  }
  if (!a.result || !a.api) throw new Error(USAGE);
  return a as Args;
}

function adminToken(): string {
  if (process.env.ADMIN_TOKEN) return process.env.ADMIN_TOKEN;
  const f = join(homedir(), ".config/bootleg/env");
  const m = existsSync(f) ? /^ADMIN_TOKEN=(.+)$/m.exec(readFileSync(f, "utf8")) : null;
  if (!m) throw new Error("brak ADMIN_TOKEN (zmienna środowiska albo ~/.config/bootleg/env)");
  return m[1].trim().replace(/^["']|["']$/g, "");
}

function withHeaders(headers: Record<string, string>): typeof fetch {
  return (input, init) => fetch(input, { ...init, headers: { ...(init?.headers as Record<string, string>), ...headers } });
}

// ---------- seed ----------

/** The result's queued artists, the hand-listed ones, every video of the history and the top tracks. */
export function seedItems(r: ExtractResult): { artists: ArtistItem[]; videos: string[]; tracks: ReturnType<typeof trackWork> } {
  const artists = new Map<string, ArtistItem>();
  for (const c of [...r.enrichQueue, ...r.enrichQueueBackground]) {
    if (!artists.has(c.key)) artists.set(c.key, { key: c.key, name: c.name, channelIds: c.channelIds, sampleTitles: c.sampleTitles.slice(0, 3) });
  }
  for (const name of new Set([...Object.keys(ARTIST_MICROGENRES), ...Object.keys(ARTIST_GRANULAR_GENRES), ...Object.keys(ARTIST_CITY)])) {
    const key = artistKey(name);
    if (key && !artists.has(key)) artists.set(key, { key, name, channelIds: [], sampleTitles: [] });
  }
  return { artists: [...artists.values()], videos: [...new Set(r.events.videoId)], tracks: trackWork(r) };
}

export async function seed(r: ExtractResult, api: EnrichApi, log: (s: string) => void) {
  const items = seedItems(r);
  let queued = 0;
  for (const b of chunk(items.artists, ADMIN_BATCH)) queued += (await api.artists(b)).pending.length;
  log(`wykonawcy: ${items.artists.length} wysłanych`);
  for (const b of chunk(items.tracks, ADMIN_BATCH)) queued += (await api.tracks(b)).pending.length;
  log(`utwory: ${items.tracks.length} wysłanych`);
  for (const b of chunk(items.videos, ADMIN_BATCH)) queued += (await api.videos(b)).pending.length;
  log(`filmy: ${items.videos.length} wysłanych`);
  log(`długość kolejki po zasileniu (nowe i czekające z tej partii): ${queued}`);
}

// ---------- report ----------

const round1 = (n: number) => Math.round(n * 10) / 10;
const pctOf = (a: number, b: number) => (b ? round1((a / b) * 100) : 0);
const csvCell = (s: string | number) => {
  const v = String(s);
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
};
const csv = (rows: (string | number)[][]) => rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n";

interface Golden {
  overview?: { valid_plays?: number; listened_minutes?: number };
  microgenres?: { id: string; plays: number }[];
  sound_cities?: { id: string; name_pl?: string; share_pct: number }[];
  chronobiology?: { city_mapped_pct?: number };
  top_artists?: { name: string }[];
  top_tracks?: { title: string; artist: string }[];
}

interface Row { name: string; value: number; golden?: number | string; note?: string }

/** Summary-year play and loop entries. */
function yearPlays(r: ExtractResult): number[] {
  const out: number[] = [];
  for (let k = 0; k < r.events.t.length; k++) {
    const kind = r.events.kind[k];
    if (kind !== "play" && kind !== "loop") continue;
    if (localParts(r.events.t[k], r.timezone.deviceZone).year === r.summaryYear) out.push(k);
  }
  return out;
}

export function measures(e: Enrichment, g: Golden): { rows: Row[]; topArtists: string[]; topTracks: string[] } {
  const r = e.result;
  const plays = yearPlays(r);
  const infoAt = (k: number) => e.artists[r.artists[r.events.artist[k]]?.key ?? ""];
  let withGenre = 0;
  let approx = 0;
  let withCity = 0;
  const genrePlays = new Map<string, number>();
  const cityPlays = new Map<string, number>();
  const minutesBy = new Map<number, number>();
  for (const k of plays) {
    const a = infoAt(k);
    const ar = r.events.artist[k];
    if (ar >= 0) minutesBy.set(ar, (minutesBy.get(ar) ?? 0) + r.events.listenedSec[k] / 60);
    if (!a) continue;
    if (a.microgenres.length > 0) {
      withGenre++;
      if (a.approximate) approx++;
      for (const m of a.microgenres) genrePlays.set(m.id, (genrePlays.get(m.id) ?? 0) + 1);
    }
    if (a.city) {
      withCity++;
      cityPlays.set(a.city, (cityPlays.get(a.city) ?? 0) + 1);
    }
  }
  const gm = g.microgenres;
  const gross = (a: number, b: number) => (b && Math.abs((a - b) / b) > 0.05 ? "różnica > 5%: wymaga uzasadnienia" : undefined);
  const minutes = r.report.minutes.main;
  const withLong = minutes + r.report.minutes.longForm;
  const rows: Row[] = [
    { name: "Odsłuchy roku", value: plays.length, golden: g.overview?.valid_plays },
    { name: "Odsłuchy z gatunkiem (%)", value: pctOf(withGenre, plays.length), golden: "cel ≥ 50" },
    { name: "w tym przybliżony (%)", value: pctOf(approx, plays.length) },
    { name: "Odsłuchy z miastem (%)", value: pctOf(withCity, plays.length), golden: g.chronobiology?.city_mapped_pct ?? "cel ≥ 45" },
    { name: "Mikrogatunki", value: genrePlays.size, golden: gm?.length },
    { name: "Mikrogatunki ≥10 odsłuchów", value: [...genrePlays.values()].filter((n) => n >= 10).length, golden: gm?.filter((m) => m.plays >= 10).length },
  ];
  const cities = new Set([...cityPlays.keys(), ...(g.sound_cities ?? []).map((c) => c.id)]);
  const cityRows = [...cities].map((id) => ({
    name: `Miasto: ${id} (%)`,
    value: pctOf(cityPlays.get(id) ?? 0, withCity),
    golden: g.sound_cities?.find((c) => c.id === id)?.share_pct,
  }));
  rows.push(...cityRows.sort((a, b) => b.value - a.value));
  rows.push(
    { name: "Minuty", value: Math.round(minutes) },
    // the golden's listened_minutes has no separate long forms: it is compared with regular plays plus long forms
    { name: "Minuty z długimi formami", value: Math.round(withLong), golden: g.overview?.listened_minutes, note: g.overview?.listened_minutes ? gross(withLong, g.overview.listened_minutes) : undefined },
    { name: "Minuty długich form", value: Math.round(r.report.minutes.longForm) },
    { name: "Długie formy", value: r.report.counts.longForms },
    { name: "Pętle", value: r.report.counts.loops },
    { name: "Minuty pętli", value: Math.round(r.report.minutes.loopKnown) },
  );
  const topArtists = [...minutesBy].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([a, m]) => `${r.artists[a].name} (${Math.round(m)} min)`);
  const topTracks = rank(r).songs.slice(0, 5).map((s) => {
    const rec = r.recordings[s.recording];
    return `${r.artists[rec.artist]?.name ?? "?"} – ${rec.title} (${s.plays})`;
  });
  return { rows, topArtists, topTracks };
}

function top50Media(e: Enrichment): string {
  const r = e.result;
  const ranked = rank(r);
  const rows: (string | number)[][] = [["rodzaj", "pozycja", "wykonawca", "tytuł", "adres", "źródło", "ok"]];
  ranked.artists.slice(0, 50).forEach((x, i) => {
    const a = r.artists[x.artist];
    const img = e.artists[a.key]?.image ?? "";
    rows.push(["wykonawca", i + 1, a.name, "", img, img ? "deezer" : "brak", ""]);
  });
  ranked.songs.slice(0, 50).forEach((s, i) => {
    const rec = r.recordings[s.recording];
    const a = r.artists[rec.artist];
    const cover = e.tracks[trackKey({ artistKey: a?.key ?? "", title: rec.title })]?.cover ?? "";
    rows.push(["utwór", i + 1, a?.name ?? "", rec.title, cover, !cover ? "brak" : cover.includes("ytimg") ? "miniatura YouTube" : "deezer", ""]);
  });
  return csv(rows);
}

export interface LongLoopRow { rodzaj: "długa forma" | "pętla"; data: string; wykonawca: string; tytuł: string; idFilmu: string; minuty: number; pętle: number }

/** Every long form of the year and 20 random loops (all when fewer). */
export function longformsLoops(r: ExtractResult, rnd: () => number): LongLoopRow[] {
  const longs: number[] = [];
  const loops: number[] = [];
  for (let k = 0; k < r.events.t.length; k++) {
    if (localParts(r.events.t[k], r.timezone.deviceZone).year !== r.summaryYear) continue;
    if (r.events.kind[k] === "long") longs.push(k);
    else if (r.events.kind[k] === "loop") loops.push(k);
  }
  for (let i = loops.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [loops[i], loops[j]] = [loops[j], loops[i]];
  }
  const row = (k: number, rodzaj: LongLoopRow["rodzaj"]): LongLoopRow => {
    const rec = r.recordings[r.events.recording[k]];
    return {
      rodzaj,
      data: new Date(r.events.t[k]).toLocaleString("sv-SE", { timeZone: r.timezone.deviceZone }).slice(0, 16),
      wykonawca: r.artists[r.events.artist[k]]?.name ?? "",
      tytuł: rec?.title ?? "",
      idFilmu: r.events.videoId[k],
      minuty: round1((r.events.listenedSec[k] + r.events.loopExtraSec[k]) / 60),
      pętle: r.events.loopCount[k],
    };
  };
  return [...longs.map((k) => row(k, "długa forma")), ...loops.slice(0, 20).sort((a, b) => a - b).map((k) => row(k, "pętla"))];
}

const fmtVal = (v: number | string | undefined) => (v === undefined ? "" : typeof v === "number" ? v.toLocaleString("pl-PL") : v);

function reportMd(m: ReturnType<typeof measures>, opts: { secs: number; state: EnrichState | null; api: string; compare?: Record<string, number> }): string {
  const cmp = opts.compare;
  const head = `| Miara | Wynik | Wzorzec | Różnica | Uwagi |${cmp ? " Poprzedni | Różnica % |" : ""}\n|---|---|---|---|---|${cmp ? "---|---|" : ""}`;
  const lines = m.rows.map((r) => {
    const diff = typeof r.golden === "number" ? round1(r.value - r.golden) : undefined;
    let tail = "";
    if (cmp) {
      const prev = cmp[r.name];
      const d = prev ? round1(((r.value - prev) / prev) * 100) : undefined;
      tail = ` ${fmtVal(prev)} | ${d === undefined ? "" : `${d}%${Math.abs(d) > 3 ? " poza ±3%" : ""}`} |`;
    }
    return `| ${r.name} | ${fmtVal(r.value)} | ${fmtVal(r.golden)} | ${fmtVal(diff)} | ${r.note ?? ""} |${tail}`;
  });
  return `# Raport wzbogacania

API: ${opts.api}
Czas przebiegu: ${opts.secs.toFixed(1)} s
Stan końcowy klienta: ${opts.state ? opts.state.phase : "brak"}${opts.state?.resetsAt ? ` (wznowienie ${opts.state.resetsAt})` : ""}

## Miary (W13.1, W13.3)

${head}
${lines.join("\n")}

## Top 5 po dojściu długości (W13.5)

| # | Wykonawcy (minuty) | Utwory (odtworzenia) |
|---|---|---|
${[0, 1, 2, 3, 4].map((i) => `| ${i + 1} | ${m.topArtists[i] ?? ""} | ${m.topTracks[i] ?? ""} |`).join("\n")}
`;
}

function goldenTops(g: Golden): string {
  if (!g.top_artists && !g.top_tracks) return "";
  return `
## Top 5 we wzorcu

| # | Wykonawcy | Utwory |
|---|---|---|
${[0, 1, 2, 3, 4].map((i) => `| ${i + 1} | ${g.top_artists?.[i]?.name ?? ""} | ${g.top_tracks?.[i] ? `${g.top_tracks[i].artist} – ${g.top_tracks[i].title}` : ""} |`).join("\n")}
`;
}

async function report(r: ExtractResult, a: Args, api: EnrichApi, deps: Deps) {
  const enricher = createEnricher({
    api,
    store: createMemoryStore(),
    rnd: Math.random,
    now: Date.now,
    sleep: deps.sleep,
    locks: null,
    // the snapshot of the same site the report asks
    snapshot: deps.snapshot ?? (() => loadSnapshot((...x) => fetch(...x), a.api)),
  });
  let state: EnrichState | null = null;
  const t0 = performance.now();
  const e = await enricher.run(r, (s) => {
    state = s;
    deps.log?.(`${s.phase} ${s.done}/${s.total}`);
  });
  const secs = (performance.now() - t0) / 1000;
  const golden: Golden = a.golden ? JSON.parse(readFileSync(a.golden, "utf8")) : {};
  const m = measures(e, golden);
  const values = Object.fromEntries(m.rows.map((x) => [x.name, x.value]));
  const compare = a.compare ? (JSON.parse(readFileSync(a.compare, "utf8")).measures as Record<string, number>) : undefined;

  const dir = dirname(a.out);
  const stem = basename(a.out).replace(/\.md$/, "");
  writeFileSync(a.out, reportMd(m, { secs, state, api: a.api, compare }) + goldenTops(golden));
  writeFileSync(join(dir, `${stem}.json`), JSON.stringify({ secs, measures: values }, null, 2));
  writeFileSync(join(dir, "top50-media.csv"), top50Media(e));
  const ll = longformsLoops(e.result, Math.random);
  writeFileSync(join(dir, "longforms-loops.csv"), csv([["rodzaj", "data", "wykonawca", "tytuł", "ID filmu", "minuty", "pętle", "ok"], ...ll.map((x) => [x.rodzaj, x.data, x.wykonawca, x.tytuł, x.idFilmu, x.minuty, x.pętle, ""])]));
}

export async function runCli(argv: string[], deps: Deps = {}): Promise<void> {
  const a = parseArgs(argv);
  const result = JSON.parse(readFileSync(a.result, "utf8")) as ExtractResult;
  const log = deps.log ?? ((s: string) => console.log(s));
  if (a.cmd === "seed") {
    const api = deps.api ?? httpApi(a.api, withHeaders({ Authorization: `Bearer ${adminToken()}` }));
    await seed(result, api, log);
  } else {
    // The browser sends its Origin; Node has none, so the report sends the site's.
    const api = deps.api ?? httpApi(a.api, withHeaders({ Origin: SITE_ORIGIN }));
    await report(result, a, api, { ...deps, log: deps.log });
  }
}

if (process.argv[1] && /enrich\.ts$/.test(process.argv[1])) {
  runCli(process.argv.slice(2)).catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
