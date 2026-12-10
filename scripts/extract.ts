/**
 * Extraction on the command line (spec S14):
 *   pnpm extract <zip…> [--year N] [--seed-all] [--tz Zone] --out result.json --report report.md [--golden wrapped.json]
 * Offline: no oEmbed, no shared channel index. Writes the result, a report
 * with every S14 measure, and top50-review.csv next to --out.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { performance } from "node:perf_hooks";
import { artistKey, fold } from "../src/lib/extract/artist";
import { extract } from "../src/lib/extract/extract";
import { cleanTitle } from "../src/lib/extract/recording";
import { localParts } from "../src/lib/extract/time";
import type { ExtractResult } from "../src/lib/extract/types";
import { videoIdOf } from "../src/lib/extract/entries";
import { ingestTakeout, type IngestTakeoutResult } from "../src/lib/takeout/ingest";

interface Args {
  files: string[];
  year?: number;
  seedAll: boolean;
  tz: string;
  out: string;
  report: string;
  golden?: string;
}

function parseArgs(argv: string[]): Args {
  const a: Args = { files: [], seedAll: false, tz: "Europe/Warsaw", out: "result.json", report: "report.md" };
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    if (x === "--year") a.year = Number(argv[++i]);
    else if (x === "--seed-all") a.seedAll = true;
    else if (x === "--tz") a.tz = argv[++i];
    else if (x === "--out") a.out = argv[++i];
    else if (x === "--report") a.report = argv[++i];
    else if (x === "--golden") a.golden = argv[++i];
    else a.files.push(x);
  }
  if (a.files.length === 0) throw new Error("usage: pnpm extract <zip…> [--year N] [--seed-all] [--tz Zone] --out result.json --report report.md [--golden wrapped.json]");
  return a;
}

const fmt = (n: number) => n.toLocaleString("pl-PL");
const pct = (a: number, b: number) => (b ? ((a - b) / b) * 100 : 0);
const within = (a: number, b: number, tol: number) => Math.abs(pct(a, b)) <= tol;
const csvCell = (s: string | number) => {
  const v = String(s);
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
};

interface Ranked {
  artists: { artist: number; plays: number }[];
  songs: { key: string; recording: number; plays: number }[];
}

/** Top artists and songs of the summary year: play + loop entries; a song sums all its recordings (D32). */
export function rank(r: ExtractResult): Ranked {
  const byArtist = new Map<number, number>();
  const byRec = new Map<number, number>();
  for (let k = 0; k < r.events.t.length; k++) {
    const kind = r.events.kind[k];
    if (kind !== "play" && kind !== "loop") continue;
    if (localParts(r.events.t[k], r.timezone.deviceZone).year !== r.summaryYear) continue;
    if (r.events.artist[k] >= 0) byArtist.set(r.events.artist[k], (byArtist.get(r.events.artist[k]) ?? 0) + 1);
    if (r.events.recording[k] >= 0) byRec.set(r.events.recording[k], (byRec.get(r.events.recording[k]) ?? 0) + 1);
  }
  const artists = [...byArtist].map(([artist, plays]) => ({ artist, plays })).sort((a, b) => b.plays - a.plays);
  const songs = r.songs
    .map((s) => {
      let best = s.recordings[0];
      let total = 0;
      for (const rec of s.recordings) {
        const n = byRec.get(rec) ?? 0;
        total += n;
        if (n > (byRec.get(best) ?? 0)) best = rec;
      }
      return { key: s.key, recording: best, plays: total };
    })
    .filter((s) => s.plays > 0)
    .sort((a, b) => b.plays - a.plays);
  return { artists, songs };
}

/** YT Music entries 29.03-24.10 of the summary year, local hours 0-4 (S14). */
function summerNights(r: ExtractResult): number {
  const from = Date.UTC(r.summaryYear, 2, 29);
  const to = Date.UTC(r.summaryYear, 9, 25);
  let n = 0;
  for (let k = 0; k < r.events.t.length; k++) {
    if (r.events.source[k] !== "ytm") continue;
    const lp = localParts(r.events.t[k], r.timezone.deviceZone);
    const day = Date.UTC(lp.year, lp.month - 1, lp.day);
    if (day >= from && day < to && lp.hour <= 4) n += 1;
  }
  return n;
}

function rawByVideo(ing: IngestTakeoutResult): Map<string, { channel: string; title: string }> {
  const m = new Map<string, { channel: string; title: string }>();
  for (const w of ing.watch) {
    for (const b of w.blocks) {
      const v = videoIdOf(b.url);
      if (v && !m.has(v)) m.set(v, { channel: b.artistRaw, title: b.title });
    }
  }
  return m;
}

function reviewCsv(r: ExtractResult, ranked: Ranked, raw: Map<string, { channel: string; title: string }>): string {
  const rows: (string | number)[][] = [["lista", "pozycja", "wykonawca", "tytuł", "odtworzenia", "ID filmu", "surowy kanał", "surowy tytuł"]];
  const topRecOf = new Map<number, number>();
  for (const s of ranked.songs) {
    const a = r.recordings[s.recording].artist;
    if (a >= 0 && !topRecOf.has(a)) topRecOf.set(a, s.recording);
  }
  ranked.artists.slice(0, 50).forEach((x, i) => {
    const rec = topRecOf.get(x.artist);
    const v = rec === undefined ? "" : r.recordings[rec].videoIds[0];
    const w = raw.get(v);
    rows.push(["wykonawcy", i + 1, r.artists[x.artist].name, rec === undefined ? "" : r.recordings[rec].title, x.plays, v, w?.channel ?? "", w?.title ?? ""]);
  });
  ranked.songs.slice(0, 50).forEach((s, i) => {
    const rec = r.recordings[s.recording];
    const v = rec.videoIds[0];
    const w = raw.get(v);
    rows.push(["utwory", i + 1, r.artists[rec.artist]?.name ?? "", rec.version ? `${rec.title} (${rec.version})` : rec.title, s.plays, v, w?.channel ?? "", w?.title ?? ""]);
  });
  return rows.map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
}

interface Golden {
  top_artists: { name: string }[];
  top_tracks: { title: string; artist: string }[];
  overview: { listened_minutes: number; valid_plays: number; skips_under_30s: number };
}

/** Top-5 check (S14): the reference top 5 inside our first 7, positions 1 and 2 identical. */
function topCheck(ours: string[], ref: string[]): { pass: boolean; note: string } {
  const first7 = ours.slice(0, 7);
  const missing = ref.slice(0, 5).filter((x) => !first7.includes(x));
  const same12 = ours[0] === ref[0] && ours[1] === ref[1];
  return { pass: missing.length === 0 && same12, note: `${missing.length ? `brak w top 7: ${missing.join(", ")}` : "top 5 w top 7"}; 1–2 ${same12 ? "identyczne" : "różne"}` };
}

const songId = (title: string, artist: string) => `${artistKey(artist)}|${fold(cleanTitle(title).clean).replace(/\s+/g, " ").trim()}`;

function sizeBreakdown(r: ExtractResult): string {
  const parts = Object.entries(r).map(([k, v]) => [k, JSON.stringify(v).length] as const).sort((a, b) => b[1] - a[1]);
  const ev = Object.entries(r.events).map(([k, v]) => [k, JSON.stringify(v).length] as const).sort((a, b) => b[1] - a[1]);
  return [
    ...parts.slice(0, 8).map(([k, n]) => `| ${k} | ${(n / 1e6).toFixed(2)} MB |`),
    ...ev.slice(0, 6).map(([k, n]) => `| events.${k} | ${(n / 1e6).toFixed(2)} MB |`),
  ].join("\n");
}

export async function runCli(argv: string[]): Promise<{ out: string; report: string; csv: string; result: ExtractResult }> {
  const args = parseArgs(argv);
  const files = args.files.map((p) => new File([readFileSync(p)], basename(p)));
  const t0 = performance.now();
  const ingested = await ingestTakeout(files);
  const result = await extract(ingested, { deviceZone: args.tz, summaryYear: args.year, seedAll: args.seedAll });
  const seconds = (performance.now() - t0) / 1000;
  const json = JSON.stringify(result);
  const ranked = rank(result);
  const raw = rawByVideo(ingested);
  const csvPath = join(dirname(args.out), "top50-review.csv");
  writeFileSync(args.out, json);
  writeFileSync(csvPath, reviewCsv(result, ranked, raw));

  const c = result.report.counts;
  const inYear = (t: number) => localParts(t, args.tz).year === result.summaryYear;
  // several channels share the name "Release - Topic" (different IDs)
  const isRelease = result.channels.map((ch) => ch.name === "Release - Topic");
  const isTopic = result.channels.map((ch) => / - Topic$/.test(ch.name));
  const recHasTopic = new Set<number>();
  for (let k = 0; k < result.events.t.length; k++) if (result.events.channel[k] >= 0 && isTopic[result.events.channel[k]] && result.events.recording[k] >= 0) recHasTopic.add(result.events.recording[k]);
  let release = 0;
  let releaseYear = 0;
  let joinedAll = 0;
  for (let k = 0; k < result.events.t.length; k++) {
    const ch = result.events.channel[k];
    const play = result.events.kind[k] === "play" || result.events.kind[k] === "loop";
    if (play && ch >= 0 && isRelease[ch]) {
      release += 1;
      if (inYear(result.events.t[k])) releaseYear += 1;
    }
    if (play && ch >= 0 && !isTopic[ch] && recHasTopic.has(result.events.recording[k])) joinedAll += 1;
  }
  const searchesYear = result.searches.filter((s) => inYear(s.t)).length;
  const bulkYear = result.saved.filter((s) => s.bulk && inYear(s.addedAt)).length;
  const bulk = result.saved.filter((s) => s.bulk).length;
  const nights = summerNights(result);
  const entries = result.events.t.length + result.otherT.length;
  const mb = json.length / 1e6;
  const topArtists = ranked.artists.slice(0, 10).map((x) => result.artists[x.artist].name);
  const topSongs = ranked.songs.slice(0, 10).map((s) => {
    const rec = result.recordings[s.recording];
    return `${rec.title} — ${result.artists[rec.artist]?.name ?? "?"}`;
  });

  const rows: string[] = [];
  const row = (name: string, expected: string, got: string, verdict: string) => rows.push(`| ${name} | ${expected} | ${got} | ${verdict} |`);
  let golden: Golden | null = null;
  if (args.golden) golden = JSON.parse(readFileSync(args.golden, "utf8")) as Golden;
  if (golden) {
    const refA = golden.top_artists.map((a) => artistKey(a.name));
    const ourA = ranked.artists.map((x) => result.artists[x.artist].key);
    const ta = topCheck(ourA, refA);
    row("Top 5 wykonawców", "top 5 wzorca w pierwszej 7, 1–2 identyczne", ta.note, ta.pass ? "PASS" : "FAIL");
    const refS = golden.top_tracks.map((t) => songId(t.title, t.artist));
    const ourS = ranked.songs.map((s) => s.key);
    const ts = topCheck(ourS, refS);
    row("Top 5 utworów", "top 5 wzorca w pierwszej 7, 1–2 identyczne", ts.note, ts.pass ? "PASS" : "FAIL");
    const o = golden.overview;
    const m = result.report.minutes.main;
    row("Minuty roku (bez długich form i pętli)", `${fmt(o.listened_minutes)} ±5%`, `${fmt(m)} (${pct(m, o.listened_minutes).toFixed(1)}%)`, within(m, o.listened_minutes, 5) ? "PASS" : "FAIL");
    row("Odtworzenia", `${fmt(o.valid_plays)} ±3%`, `${fmt(c.plays)} (${pct(c.plays, o.valid_plays).toFixed(1)}%)`, within(c.plays, o.valid_plays, 3) ? "PASS" : "FAIL");
    row("Przewinięcia", `${fmt(o.skips_under_30s)} ±10%`, `${fmt(c.skips)} (${pct(c.skips, o.skips_under_30s).toFixed(1)}%)`, within(c.skips, o.skips_under_30s, 10) ? "PASS" : "FAIL");
    row("YT Music latem, godziny 0–4", "784 ±3%", `${fmt(nights)} (${pct(nights, 784).toFixed(1)}%)`, within(nights, 784, 3) ? "PASS" : "FAIL");
  } else {
    row("Minuty roku (bez długich form i pętli)", "—", fmt(result.report.minutes.main), "—");
    row("Odtworzenia", "—", fmt(c.plays), "—");
    row("Przewinięcia", "—", fmt(c.skips), "—");
    row("YT Music latem, godziny 0–4", "784 ±3%", fmt(nights), within(nights, 784, 3) ? "PASS" : "FAIL");
  }
  row("Wpisy historii po połączeniu", "76 169 (oba eksporty razem)", fmt(entries), "—");
  // One scope per measure (SEB-509 pkt 5), as measured in docs/audit/przeglad-fable.md and przeglad-spec-fable.md:
  // Release - Topic and searches: plays of the summary year; video+audio: the year (2 024 candidates);
  // bulk imports: all saved items (457 of 1 004, none dated in the year).
  row("„Release - Topic” bez wykonawcy (odtworzenia w roku)", "114", `${fmt(releaseYear)} (całość: ${fmt(release)})`, releaseYear === 114 ? "PASS" : "FAIL");
  row("Teledysk połączony z audio (w roku)", "co najmniej 781", `${fmt(result.report.videoAudioJoined)} (całość: ${fmt(joinedAll)})`, result.report.videoAudioJoined >= 781 ? "PASS" : "FAIL");
  row("Pozycje z importów hurtowych (cała historia)", "457", `${fmt(bulk)} (w roku: ${fmt(bulkYear)})`, bulk === 457 ? "PASS" : "FAIL");
  row("Potwierdzone wyszukania (w roku)", "141", `${fmt(searchesYear)} (całość: ${fmt(result.searches.length)})`, searchesYear === 141 ? "PASS" : "FAIL");
  row("Kandydaci w enrichQueue", "1 913", fmt(result.enrichQueue.length), result.enrichQueue.length === 1913 ? "PASS" : "FAIL");
  row("Film w tle", "65", fmt(c.background), c.background === 65 ? "PASS" : "FAIL");
  row("Sesje", "763", fmt(c.sessions), c.sessions === 763 ? "PASS" : "FAIL");
  row("Rozmiar wyniku", "poniżej 6 MB", `${mb.toFixed(2)} MB`, mb < 6 ? "PASS" : "FAIL");
  row("Czas (odczyt + ekstrakcja, Node)", "poniżej 15 s", `${seconds.toFixed(1)} s`, seconds < 15 ? "PASS" : "FAIL");

  const md = `# Raport ekstrakcji

Pliki: ${args.files.map((f) => `\`${basename(f)}\``).join(", ")}. Rok podsumowania: ${result.summaryYear}. Strefa urządzenia: ${args.tz}.
Strefa eksportu: ${result.timezone.label ?? "UTC (JSON)"}, przesunięcie ${result.timezone.offsetMin} min${result.timezone.assumed ? ", zgadywane" : ""}.

## Miary z S14

| Miara | Oczekiwane | Wynik | Werdykt |
|---|---|---|---|
${rows.join("\n")}

## Nowy wzorzec (S14: zapisane po pierwszym przebiegu)

| Miara | Wynik |
|---|---|
| Sesje | ${fmt(c.sessions)} |
| Pętle | ${fmt(c.loops)} |
| Próba kontrolna pętli | ${fmt(c.loopControl)} |
| Długie formy | ${fmt(c.longForms)} |
| Minuty: przycięte do 5 min | ${fmt(result.report.minutes.capped5)} |
| Minuty: przycięte do 10 min | ${fmt(result.report.minutes.capped10)} |
| Minuty długich form | ${fmt(result.report.minutes.longForm)} |
| Minuty pętli przy znanej długości | ${fmt(result.report.minutes.loopKnown)} |
| Usunięte filmy w roku | ${fmt(c.deleted)} |
| Bez wykonawcy w roku | ${fmt(c.noArtist)} |
| Muzyka według reguły (cała historia) | ${Object.entries(result.report.musicByRule).map(([k, v]) => `${k}: ${fmt(v)}`).join(", ")} |
| Pominięte | reklamy ${fmt(result.report.skipped.ads)}, bez ID ${fmt(result.report.skipped.noVideoId)}, złe daty ${fmt(result.report.skipped.badDate)} |
| Łączenie eksportów | pliki ${result.report.mergedExports.files}, duplikaty ${fmt(result.report.mergedExports.exactDuplicates)}, bliskie pary ${fmt(result.report.mergedExports.nearPairs)}, przywrócone tytuły ${fmt(result.report.mergedExports.titlesRestored)} |
| Tło kolejki | ${fmt(result.enrichQueueBackground.length)} |

## Top 10

| # | Wykonawca | Utwór |
|---|---|---|
${topArtists.map((a, i) => `| ${i + 1} | ${a} | ${topSongs[i] ?? ""} |`).join("\n")}

## Rozmiar wyniku według pól

| Pole | Rozmiar |
|---|---|
${sizeBreakdown(result)}
`;
  writeFileSync(args.report, md);
  return { out: args.out, report: args.report, csv: csvPath, result };
}

if (process.argv[1] && /extract\.ts$/.test(process.argv[1])) {
  runCli(process.argv.slice(2)).then(
    (r) => console.log(`zapisano: ${r.out}, ${r.report}, ${r.csv}`),
    (e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    }
  );
}
