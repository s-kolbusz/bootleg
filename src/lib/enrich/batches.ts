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
 * The real items and their decoys (known or queued elsewhere, so they add no
 * load), shuffled together. Never fewer decoys than real items (D27): the
 * caller builds batches with decoyBatches, which guarantees it.
 */
export function mixWithDecoys<T>(real: T[], decoys: T[], rnd: () => number): T[] {
  if (decoys.length < real.length) throw new Error(`mixWithDecoys: ${decoys.length} decoys for ${real.length} real items`);
  return shuffle([...real, ...decoys], rnd);
}

/**
 * Pins a decoy to every real id that has none, or whose decoy left the pool,
 * spreading them over the pool in a random order. Pinned decoys live in the
 * saved progress, so a retry or a resumed run sends an item with the same
 * decoys and comparing batches cannot tell them apart. An id gets none when
 * the pool is empty.
 */
export function pinDecoys(ids: string[], pool: string[], pinned: Record<string, string[]>, rnd: () => number): void {
  const inPool = new Set(pool);
  const order = shuffle(pool, rnd);
  let next = 0;
  for (const id of ids) {
    const have = pinned[id];
    if (have && have.length > 0 && have.every((d) => inPool.has(d))) continue;
    if (order.length === 0) {
      delete pinned[id];
      continue;
    }
    pinned[id] = [order[next++ % order.length]];
  }
}

/**
 * Batches of at most `size` real items whose pinned decoys, counted once,
 * are at least as many as the items. Items without a decoy are left out
 * (nothing to hide them among).
 */
export function decoyBatches<T>(real: T[], idOf: (t: T) => string, pinned: Record<string, string[]>, size: number): { real: T[]; decoys: string[] }[] {
  const out: { real: T[]; decoys: string[] }[] = [];
  let cur: T[] = [];
  let ds = new Set<string>();
  for (const t of real) {
    const d = pinned[idOf(t)] ?? [];
    if (d.length === 0) continue;
    const next = new Set([...ds, ...d]);
    if (cur.length > 0 && (cur.length + 1 > size || next.size < cur.length + 1)) {
      out.push({ real: cur, decoys: [...ds] });
      cur = [t];
      ds = new Set(d);
      continue;
    }
    cur.push(t);
    ds = next;
  }
  if (cur.length > 0) out.push({ real: cur, decoys: [...ds] });
  return out;
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

const LONG_GAP_SEC = 20 * 60;

/**
 * Videos whose real length matters, most important first (spec W9):
 * 0. videos of the year's top 100 tracks (their minutes lead the cards),
 * 1. long-form and loop candidates, 2. videos of the queued artists,
 * 3. every other summary-year video, also without an artist, and saved videos without an artist.
 */
export function videoWork(result: ExtractResult): { tier: 0 | 1 | 2 | 3; ids: string[] }[] {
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
  // only videos played in the summary year: another year's (or a never-played alias's) id would leak history outside the summary
  const playedInYear = new Set(inYear.map((k) => ev.videoId[k]));
  const tier0 = take(topRecordings(result).flatMap((r) => result.recordings[r].videoIds.filter((id) => playedInYear.has(id))));
  const tier1 = take(inYear.filter((k) => ev.kind[k] === "long" || ev.kind[k] === "loop" || ev.gapSec[k] >= LONG_GAP_SEC).map((k) => ev.videoId[k]));
  const tier2 = take(result.enrichQueue.flatMap((c) => c.videoIds));
  const tier3 = take([...inYear.map((k) => ev.videoId[k]), ...result.saved.filter((s) => s.artist < 0).map((s) => s.videoId)]);
  return [
    { tier: 0 as const, ids: tier0 },
    { tier: 1 as const, ids: tier1 },
    { tier: 2 as const, ids: tier2 },
    { tier: 3 as const, ids: tier3 },
  ].filter((w) => w.ids.length > 0);
}

export const TOP_TRACKS = 100;
export const trackKey = (t: { artistKey: string; title: string }) => `${t.artistKey}\u0000${t.title}`;

/** Indexes of the year's most played recordings with an artist (plays and loops), at most TOP_TRACKS. */
function topRecordings(result: ExtractResult): number[] {
  const ev = result.events;
  const plays = new Map<number, number>();
  for (let k = 0; k < ev.t.length; k++) {
    const r = ev.recording[k];
    if (r < 0 || ev.artist[k] < 0 || (ev.kind[k] !== "play" && ev.kind[k] !== "loop")) continue;
    if (localParts(ev.t[k], result.timezone.deviceZone).year !== result.summaryYear) continue;
    plays.set(r, (plays.get(r) ?? 0) + 1);
  }
  return [...plays.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, TOP_TRACKS).map(([r]) => r);
}

/** Covers, albums, guests and lengths for the year's top 100 recordings, then the queue's sample titles. */
export function trackWork(result: ExtractResult): TrackItem[] {
  const out = new Map<string, TrackItem>();
  const add = (t: TrackItem) => {
    if (!out.has(trackKey(t))) out.set(trackKey(t), t);
  };
  for (const r of topRecordings(result)) {
    const rec = result.recordings[r];
    const a = result.artists[rec.artist];
    if (a) add({ artistKey: a.key, artistName: a.name, title: rec.title });
  }
  for (const c of result.enrichQueue) for (const title of c.sampleTitles) add({ artistKey: c.key, artistName: c.name, title });
  return [...out.values()];
}

/** The cover oEmbed would give for a video (D5): YouTube's own thumbnail URL, no request needed. */
export const videoThumbnail = (videoId: string) => `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
