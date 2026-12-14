/**
 * Gallery datasets (`public/gallery/<id>.json`, synthetic listeners built by
 * scripts/gallery/build-datasets.ts), loaded the way the gallery loads them.
 */
import { readFileSync, readdirSync } from "node:fs";
import { refreshDatasetCopy } from "../takeout/copy";
import type { WrappedDataset } from "../../types/wrapped";

export function galleryDataset(id: string): WrappedDataset {
  return refreshDatasetCopy(JSON.parse(readFileSync(`public/gallery/${id}.json`, "utf8")) as WrappedDataset);
}

/**
 * Every gallery profile, plus two reworked copies of `j-history` (the only
 * profile with the new cards) that take the branches of the cards' own text
 * the profile itself does not: the other side of every "same as card NN",
 * a guest with own tracks, a song with no tie, a long session and none,
 * a first track never replayed, a silent breakup, no veterans, under an hour.
 */
export function galleryCases(): { id: string; data: WrappedDataset }[] {
  const ids = readdirSync("public/gallery")
    .filter((f) => f.endsWith(".json") && f !== "index.json")
    .map((f) => f.slice(0, -5))
    .sort();
  const cases = ids.map((id) => ({ id, data: galleryDataset(id) }));

  const a = galleryDataset("j-history");
  a.top_guest!.guests[0].own_plays = 25;
  for (const r of a.year_long_track!.runners) r.months = 1;
  a.top_tracks[0].title = a.year_long_track!.title;
  a.top_tracks[0].artist = a.year_long_track!.artist;
  a.veteran_artists[0].name = a.most_loyal!.artists[0].name;
  a.obsessions.longest_loop.title = a.loop_of_year!.title;
  a.obsessions.longest_loop.artist = a.loop_of_year!.artist;
  a.obsessions.longest_sessions![0].hours = 5;
  a.first_track!.later_plays = 0;
  a.drop!.artists[0].plays = 0;
  cases.push({ id: "j-history (other branches A)", data: a });

  const b = galleryDataset("j-history");
  b.top_tracks[0].title = "Another Song Entirely";
  b.veteran_artists = [];
  b.obsessions.detected_loops = [];
  b.obsessions.longest_loop.title = "Another Song Entirely";
  b.obsessions.longest_sessions = [];
  b.top_artists[0].hours = 0.4;
  b.top_artists[0].plays = 40;
  b.overview.avg_hours_per_active_day = 0.3;
  b.overview.nonstop_days = 0.6;
  b.multi_year = b.multi_year.filter((y) => y.year === b.meta.year);
  cases.push({ id: "j-history (other branches B)", data: b });

  return cases;
}
