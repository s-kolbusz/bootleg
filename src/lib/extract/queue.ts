/**
 * Enrichment queues (spec S11). Candidates carry names and IDs only: no play
 * counts, no dates. The order is for the device; the enrichment client
 * shuffles every batch and mixes in decoys before sending.
 */
import type { Artist, EnrichCandidate, Recording } from "./types";

export const MAIN_QUEUE_CAP = 2000;
const MIN_PLAYS = 2;
const SAMPLE_TITLES = 3;

export function buildQueues(
  artists: Artist[],
  recordings: Recording[],
  /** play and loop entries with an artist */
  plays: { artist: number; year: number; videoId: string }[],
  summaryYear: number,
  savedArtistsThisYear: Set<number>,
  opts: { seedAll?: boolean } = {}
): { enrichQueue: EnrichCandidate[]; enrichQueueBackground: EnrichCandidate[] } {
  const counts = new Map<number, number>();
  const videoPlays = new Map<string, number>();
  for (const p of plays) {
    if (p.artist < 0) continue;
    if (!opts.seedAll && p.year !== summaryYear) continue;
    counts.set(p.artist, (counts.get(p.artist) ?? 0) + 1);
    videoPlays.set(p.videoId, (videoPlays.get(p.videoId) ?? 0) + 1);
  }

  const recsOf = new Map<number, Recording[]>();
  for (const r of recordings) {
    if (r.artist < 0) continue;
    const list = recsOf.get(r.artist) ?? [];
    list.push(r);
    recsOf.set(r.artist, list);
  }

  const candidate = (i: number): EnrichCandidate => {
    const a = artists[i];
    const recs = recsOf.get(i) ?? [];
    const ranked = recs
      .map((r, order) => ({ r, order, n: r.videoIds.reduce((s, v) => s + (videoPlays.get(v) ?? 0), 0) }))
      .sort((x, y) => y.n - x.n || x.order - y.order);
    const titles: string[] = [];
    for (const { r } of ranked) {
      if (!titles.includes(r.title)) titles.push(r.title);
      if (titles.length === SAMPLE_TITLES) break;
    }
    return {
      key: a.key,
      name: a.name,
      channelIds: [...a.channelIds],
      sampleTitles: titles,
      videoIds: [...new Set(recs.flatMap((r) => r.videoIds))],
    };
  };

  const ranked = [...counts.entries()].sort((x, y) => y[1] - x[1] || (artists[x[0]].key < artists[y[0]].key ? -1 : 1));
  const eligible = ranked.filter(([, n]) => n >= MIN_PLAYS).map(([i]) => i);
  const main = opts.seedAll ? eligible : eligible.slice(0, MAIN_QUEUE_CAP);
  const inMain = new Set(main);
  for (const i of [...savedArtistsThisYear].sort((a, b) => a - b)) {
    if (!inMain.has(i) && artists[i]) {
      main.push(i);
      inMain.add(i);
    }
  }
  const background = ranked.map(([i]) => i).filter((i) => !inMain.has(i));
  return { enrichQueue: main.map(candidate), enrichQueueBackground: background.map(candidate) };
}
