/**
 * Card test gallery: builds synthetic listening datasets with the REAL browser
 * parsing core (TakeoutEngine, inline, like scripts/real-data-check.ts) and
 * writes them to public/gallery/*.json. No real personal data: every history
 * is generated from src/lib/__fixtures__/synthetic.ts profiles.
 *
 *   pnpm exec tsx scripts/gallery/build-datasets.ts [id …]
 *
 * With ids, only those datasets are rebuilt and the index keeps its entries.
 *
 * Then open the dev server at /#gallery (see src/gallery/Gallery.tsx) or run
 * scripts/gallery/capture.cjs to screenshot every card.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { historyEventsOf, historySearchesOf } from "../../src/lib/cards/history";
import { toPlayEvents } from "../../src/lib/extract/adapter";
import { extract } from "../../src/lib/extract/extract";
import { buildDataset } from "../../src/lib/takeout/build";
import { ingestTakeout } from "../../src/lib/takeout/ingest";
import { TakeoutEngine } from "../../src/lib/takeout/engine";
import type { NamedBlob } from "../../src/lib/takeout/zip";
import type { WrappedDataset } from "../../src/types/wrapped";
import { makeHtml, makeProfileHistory, makeProfilePlays, makeSearchesHtml, type ListeningProfile } from "../../src/lib/__fixtures__/synthetic";
import { GALLERY_PROFILES as profiles } from "../../src/lib/__fixtures__/galleryProfiles";

const OUT = "public/gallery";

const named = (name: string, text: string): NamedBlob => {
  const blob = new Blob([text]);
  return { name, size: blob.size, slice: (a?: number, b?: number) => blob.slice(a, b) };
};

/**
 * A profile with long forms or searches: the same steps as TakeoutEngine.parse,
 * plus a search history file and the lengths of the sets (in the app those
 * come from enrichment; without them no entry is "long").
 */
async function buildWithExtras(id: string, profile: ListeningProfile, extra: ListeningProfile[]): Promise<WrappedDataset> {
  const h = makeProfileHistory(profile);
  const files = [named("watch-history.html", makeHtml([...extra.flatMap((x) => makeProfilePlays(x)), ...h.plays]))];
  if (h.searches.length) files.push(named("search-history.html", makeSearchesHtml(h.searches)));
  const knownDurations = new Map([...h.knownDurations].map(([v, sec]) => [v, { sec, source: "youtube" as const }]));
  const result = await extract(await ingestTakeout(files, {}), { deviceZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", knownDurations });
  const { dataset } = buildDataset(toPlayEvents(result, null, { includeRegularYt: true }), {
    includeRegularYt: true,
    year: result.summaryYear,
    history: { events: historyEventsOf(result, { includeRegularYt: true }), monthsWithData: result.monthsWithData, searches: historySearchesOf(result) },
  });
  console.log(
    `${id.padEnd(14)} year ${dataset.meta.year}  plays ${dataset.overview.valid_plays}  long ${dataset.long_forms?.count}  searches ${dataset.searched?.count}  ` +
      `guest ${dataset.top_guest?.guests[0]?.name} ${dataset.top_guest?.guests[0]?.plays}  year-long ${dataset.year_long_track?.title} ${dataset.year_long_track?.months}  first ${dataset.first_track?.title} ${dataset.first_track?.date} ${dataset.first_track?.time}`
  );
  return dataset;
}

async function build(id: string, profile: ListeningProfile, extra: ListeningProfile[] = []): Promise<WrappedDataset> {
  if (profile.longForms || profile.searchProb) return buildWithExtras(id, profile, extra);
  const html = makeHtml([...extra.flatMap((x) => makeProfilePlays(x)), ...makeProfilePlays(profile)]);
  const file = named("watch-history.html", html);
  const engine = new TakeoutEngine();
  const { dataset, info } = await engine.parse([file]);
  console.log(
    `${id.padEnd(14)} year ${dataset.meta.year}  plays ${dataset.overview.valid_plays}  artists ${dataset.overview.unique_artists}  ` +
      `regularYt ${info.regularYtPlays}  years ${dataset.multi_year.map((y) => y.year).join(",")}  cities ${dataset.sound_cities.length}  ` +
      `scenes ${dataset.overview.total_microgenres}  breakouts ${dataset.eras.filter((e) => e.breakout_artist).length}  veterans ${dataset.veteran_artists.length}`
  );
  return dataset;
}

/** Fake enrichment: images/covers point at files in public/media, listening age set. */
function fakeEnrich(ds: WrappedDataset, media: { artists: string[]; covers: string[] }): WrappedDataset {
  const out: WrappedDataset = JSON.parse(JSON.stringify(ds));
  const art = (name: string) => `/media/artists/${media.artists[Math.abs(hash(name)) % media.artists.length]}`;
  const cov = (key: string) => `/media/covers/${media.covers[Math.abs(hash(key)) % media.covers.length]}`;
  const fixArtist = <T extends { name: string; image: string | null }>(a: T) => ({ ...a, image: art(a.name) });
  out.top_artists = out.top_artists.map(fixArtist);
  out.top_tracks = out.top_tracks.map((t, i) => ({ ...t, cover: cov(t.title + t.artist), year: 2010 + (i % 16) }));
  out.quiz_top_artist = out.quiz_top_artist.map(fixArtist);
  out.breakthrough_artists = out.breakthrough_artists.map(fixArtist);
  out.veteran_artists = out.veteran_artists.map(fixArtist);
  out.obsessions.artist_marathons = out.obsessions.artist_marathons.map((m) => ({ ...m, image: art(m.artist) }));
  out.obsessions.longest_loop.cover = cov(out.obsessions.longest_loop.title);
  out.obsessions.most_consistent = out.obsessions.most_consistent.map(fixArtist);
  out.eras = out.eras.map((e) => ({
    ...e,
    top_artist: e.top_artist ? fixArtist(e.top_artist) : null,
    breakout_artist: e.breakout_artist ? fixArtist(e.breakout_artist) : e.breakout_artist,
    top_track: e.top_track ? { ...e.top_track, cover: cov(e.top_track.title + e.top_track.artist) } : null,
  }));
  out.sound_cities = out.sound_cities.map((c) => ({ ...c, top_artists: c.top_artists.map(fixArtist) }));
  out.microgenres = out.microgenres.map((m) => ({ ...m, top_artists: m.top_artists.map(fixArtist) }));
  out.competitive.listening_age = 7;
  out.competitive.mean_release_year = 2019;
  out.competitive.listening_age_basis_pl = "Średni rok wydania 2019 (42 utwory z datą)";
  out.competitive.listening_age_basis_en = "Mean release year 2019 (42 dated tracks)";
  out.overview.dated_tracks_count = 42;
  out.overview.median_release_year = 2019;
  out.overview.fresh_2025_2026_pct = 31;
  out.competitive.oldest_throwback = { ...out.top_tracks[4], year: 1998 };
  return out;
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h;
}

await mkdir(OUT, { recursive: true });
const only = process.argv.slice(2);
const index: { id: string; label: string; src?: string }[] = [];
for (const [id, { label, profile, extra }] of Object.entries(profiles)) {
  if (only.length && !only.includes(id)) continue;
  const ds = await build(id, profile, extra);
  await writeFile(`${OUT}/${id}.json`, JSON.stringify(ds));
  index.push({ id, label });
  if (id === "b-us-pop") {
    const media = {
      artists: (await readdir("public/media/artists")).filter((f) => f.endsWith(".jpg")).sort(),
      covers: (await readdir("public/media/covers")).filter((f) => f.endsWith(".jpg")).sort(),
    };
    await writeFile(`${OUT}/b-us-pop-enriched.json`, JSON.stringify(fakeEnrich(ds, media)));
    index.push({ id: "b-us-pop-enriched", label: "English/US pop with fake enrichment (images from /media, listening age 7)" });
  }
}
if (only.length) {
  // a partial run: only the labels of the rebuilt datasets change in the index
  const kept: typeof index = JSON.parse(await readFile(`${OUT}/index.json`, "utf8"));
  await writeFile(`${OUT}/index.json`, JSON.stringify(kept.map((e) => index.find((x) => x.id === e.id) ?? e), null, 2));
  console.log(`rebuilt ${index.map((e) => e.id).join(", ")} in ${OUT}/`);
  process.exit(0);
}
// g: the owner's demo, as-is (served from its own path, not copied)
index.push({ id: "g-demo", label: "Owner's demo (public/data/wrapped-2026.json as-is)", src: "/data/wrapped-2026.json" });
await writeFile(`${OUT}/index.json`, JSON.stringify(index, null, 2));
console.log(`wrote ${index.length} datasets to ${OUT}/`);
