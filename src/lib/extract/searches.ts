/**
 * Confirmed searches (spec S10, D18): a query matches an artist when the
 * artist's (or one of their recordings') full words appear in it in order,
 * and counts only when that artist was played within the next 10 minutes.
 * Everything else is dropped here and never counted.
 */
import { artistWords } from "./artist";

const CONFIRM_MS = 10 * 60_000;

function containsRun(query: string[], words: string[]): boolean {
  if (words.length === 0 || words.length > query.length) return false;
  outer: for (let i = 0; i + words.length <= query.length; i++) {
    for (let j = 0; j < words.length; j++) if (query[i + j] !== words[j]) continue outer;
    return true;
  }
  return false;
}

/** First play time strictly after `t`, from a sorted list. */
function firstAfter(times: number[], t: number): number | null {
  let lo = 0;
  let hi = times.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo < times.length ? times[lo] : null;
}

export function matchSearches(
  searches: { query: string; t: number }[],
  artists: { index: number; words: string[] }[],
  recordings: { index: number; artist: number; words: string[] }[],
  plays: { t: number; artist: number }[]
): { artist: number; t: number }[] {
  // candidates by first word: [artist, words]
  const byFirst = new Map<string, { artist: number; words: string[] }[]>();
  const add = (artist: number, words: string[]) => {
    if (!words.length || artist < 0) return;
    const list = byFirst.get(words[0]) ?? [];
    list.push({ artist, words });
    byFirst.set(words[0], list);
  };
  for (const a of artists) add(a.index, a.words);
  for (const r of recordings) add(r.artist, r.words);

  const playTimes = new Map<number, number[]>();
  for (const p of plays) {
    const list = playTimes.get(p.artist) ?? [];
    list.push(p.t);
    playTimes.set(p.artist, list);
  }
  for (const list of playTimes.values()) list.sort((a, b) => a - b);

  const out: { artist: number; t: number }[] = [];
  for (const s of searches) {
    const q = artistWords(s.query);
    const hit = new Set<number>();
    for (const w of new Set(q)) {
      for (const c of byFirst.get(w) ?? []) {
        if (hit.has(c.artist) || !containsRun(q, c.words)) continue;
        const next = firstAfter(playTimes.get(c.artist) ?? [], s.t);
        if (next !== null && next - s.t <= CONFIRM_MS) hit.add(c.artist);
      }
    }
    for (const a of hit) out.push({ artist: a, t: s.t });
  }
  return out;
}
