/**
 * Read-only sanity check of the browser parsing core on a real Takeout.
 * Not shipped. Prints timing, peak memory and headline numbers, and compares
 * them with a reference dataset built by the Python pipeline. Prints only
 * aggregates and top-5 artist names; writes nothing.
 *
 *   pnpm exec tsx scripts/real-data-check.ts <takeout.zip|history.html> [more parts…] [--ref public/data/wrapped-2026.json]
 */
import { openAsBlob } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { TakeoutEngine } from "../src/lib/takeout/engine";
import type { NamedBlob } from "../src/lib/takeout/zip";
import type { WrappedDataset } from "../src/types/wrapped";

const args = process.argv.slice(2);
const refIdx = args.indexOf("--ref");
const refPath = refIdx >= 0 ? args.splice(refIdx, 2)[1] : "public/data/wrapped-2026.json";
if (args.length === 0) {
  console.error("usage: tsx scripts/real-data-check.ts <file> [file…] [--ref ref.json]");
  process.exit(2);
}

let peakRss = 0;
const sampler = setInterval(() => {
  peakRss = Math.max(peakRss, process.memoryUsage().rss);
}, 20);
const mb = (n: number) => `${(n / 1048576).toFixed(0)} MB`;

const files: NamedBlob[] = [];
for (const p of args) {
  const blob = await openAsBlob(p);
  files.push({ name: basename(p), size: blob.size, slice: (a?: number, b?: number) => blob.slice(a, b) });
}

const baseRss = process.memoryUsage().rss;
const t0 = performance.now();
const stageAt: Record<string, number> = {};
const engine = new TakeoutEngine();
const { dataset: ds, info } = await engine.parse(files, {
  onProgress: (p) => {
    if (!(p.stage in stageAt)) stageAt[p.stage] = performance.now() - t0;
  },
});
const tParse = performance.now() - t0;
const t1 = performance.now();
const ytmOnly = engine.recompute({ includeRegularYt: false });
const tRecompute = performance.now() - t1;
clearInterval(sampler);
peakRss = Math.max(peakRss, process.memoryUsage().rss);

const row = (label: string, ours: unknown, ref?: unknown) =>
  console.log(`  ${label.padEnd(26)} ${String(ours).padEnd(28)} ${ref === undefined ? "" : String(ref)}`);

console.log("\n== timing / memory");
row("stage starts (ms)", JSON.stringify(Object.fromEntries(Object.entries(stageAt).map(([k, v]) => [k, Math.round(v)]))));
row("parse total", `${Math.round(tParse)} ms`);
row("recompute (YTM only)", `${Math.round(tRecompute)} ms`);
row("RSS before / peak", `${mb(baseRss)} / ${mb(peakRss)}`);
row("maxRSS (resourceUsage)", mb(process.resourceUsage().maxRSS * 1024));

console.log("\n== session info");
console.log(JSON.stringify({ ...info, sourceFiles: info.sourceFiles.length }, null, 0));

let ref: WrappedDataset | null = null;
try {
  ref = JSON.parse(await readFile(refPath, "utf8"));
} catch {
  /* no reference */
}
const o = ds.overview;
const r = ref?.overview;
console.log(`\n== headline (ours vs ${ref ? refPath : "no reference"})`);
row("year", ds.meta.year, ref?.meta.year);
row("raw_starts", o.raw_starts, r?.raw_starts);
row("valid_plays", o.valid_plays, r?.valid_plays);
row("listened_minutes", o.listened_minutes, r?.listened_minutes);
row("skips_under_30s", o.skips_under_30s, r?.skips_under_30s);
row("unique_artists", o.unique_artists, r?.unique_artists);
row("unique_tracks", o.unique_tracks, r?.unique_tracks);
row("active_days", o.active_days, r?.active_days);
row("ytm_plays / yt_music", `${o.ytm_plays} / ${o.yt_music_plays}`, r ? `${r.ytm_plays} / ${r.yt_music_plays}` : undefined);
row("city_mapped_pct", ds.chronobiology.city_mapped_pct, ref?.chronobiology.city_mapped_pct);
row("valid_plays (YTM only)", ytmOnly.overview.valid_plays);
console.log("  top 5 artists (ours | reference):");
for (let i = 0; i < 5; i++) {
  const a = ds.top_artists[i];
  const b = ref?.top_artists[i];
  console.log(`   ${i + 1}. ${a ? `${a.name} (${a.plays})` : "-"}`.padEnd(40) + (b ? `${b.name} (${b.plays})` : ""));
}
