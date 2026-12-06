/**
 * What the client asks about, in which order, and how each batch is hidden
 * among decoys (spec W10, D27). Pure functions of the extraction result.
 */
import { localParts } from "../extract/time";
import type { ExtractResult } from "../extract/types";
import type { TrackItem } from "./api";

/** Fisher–Yates with an injected random source. */
export function shuffle<T>(items: T[], rnd: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * The real items plus about as many decoys drawn from the pool (known or
 * queued elsewhere, so they add no load), shuffled together. With a small
 * pool there are fewer decoys; the caller passes pools without real items.
 */
export function mixWithDecoys<T>(real: T[], pool: T[], rnd: () => number): T[] {
  const decoys = shuffle(pool, rnd).slice(0, real.length);
  return shuffle([...real, ...decoys], rnd);
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

const LONG_GAP_SEC = 20 * 60;

/**
 * Videos whose real length matters, most important first (spec W9):
 * 1. long-form and loop candidates, 2. videos of the queued artists,
 * 3. every other summary-year video, also without an artist, and saved videos without an artist.
 */
export function videoWork(result: ExtractResult): { tier: 1 | 2 | 3; ids: string[] }[] {
  const ev = result.events;
  const seen = new Set<string>();
  const take = (ids: Iterable<string>) => {
    const out: string[] = [];
    for (const id of ids) if (!seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
    return out;
  };
  const inYear: number[] = [];
  for (let k = 0; k < ev.t.length; k++) if (localParts(ev.t[k], result.timezone.deviceZone).year === result.summaryYear) inYear.push(k);
  const tier1 = take(inYear.filter((k) => ev.kind[k] === "long" || ev.kind[k] === "loop" || ev.gapSec[k] >= LONG_GAP_SEC).map((k) => ev.videoId[k]));
  const tier2 = take(result.enrichQueue.flatMap((c) => c.videoIds));
  const tier3 = take([...inYear.map((k) => ev.videoId[k]), ...result.saved.filter((s) => s.artist < 0).map((s) => s.videoId)]);
  return [
    { tier: 1 as const, ids: tier1 },
    { tier: 2 as const, ids: tier2 },
    { tier: 3 as const, ids: tier3 },
  ].filter((w) => w.ids.length > 0);
}

export const TOP_TRACKS = 100;
export const trackKey = (t: { artistKey: string; title: string }) => `${t.artistKey}\u0000${t.title}`;

/** Covers, albums, guests and lengths for the year's top 100 recordings, then the queue's sample titles. */
export function trackWork(result: ExtractResult): TrackItem[] {
  const ev = result.events;
  const plays = new Map<number, number>();
  for (let k = 0; k < ev.t.length; k++) {
    const r = ev.recording[k];
    if (r < 0 || ev.artist[k] < 0 || (ev.kind[k] !== "play" && ev.kind[k] !== "loop")) continue;
    if (localParts(ev.t[k], result.timezone.deviceZone).year !== result.summaryYear) continue;
    plays.set(r, (plays.get(r) ?? 0) + 1);
  }
  const out = new Map<string, TrackItem>();
  const add = (t: TrackItem) => {
    if (!out.has(trackKey(t))) out.set(trackKey(t), t);
  };
  const top = [...plays.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, TOP_TRACKS);
  for (const [r] of top) {
    const rec = result.recordings[r];
    const a = result.artists[rec.artist];
    if (a) add({ artistKey: a.key, artistName: a.name, title: rec.title });
  }
  for (const c of result.enrichQueue) for (const title of c.sampleTitles) add({ artistKey: c.key, artistName: c.name, title });
  return [...out.values()];
}

/** The cover oEmbed would give for a video (D5): YouTube's own thumbnail URL, no request needed. */
export const videoThumbnail = (videoId: string) => `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
