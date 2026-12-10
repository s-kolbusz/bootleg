/**
 * What the "Customize" panel offers for a kept result: the years that can be
 * summarised and the regular-YouTube channels worth a second look.
 */
import { TOO_LITTLE_PLAYS } from "./extract";
import { localParts } from "./time";
import type { ExtractResult } from "./types";

export interface YearChoice {
  year: number;
  plays: number;
}

export interface SuspectChannel {
  id: string;
  name: string;
  /** Plays in the given year. */
  plays: number;
  excluded: boolean;
}

export const SUSPECT_LIMIT = 20;

const isPlay = (r: ExtractResult, k: number) => r.events.kind[k] === "play" || r.events.kind[k] === "loop";

/** Years with data and at least as many plays as the summary year needs, newest first. */
export function yearChoices(r: ExtractResult): YearChoice[] {
  const plays = new Map<number, number>();
  for (let k = 0; k < r.events.t.length; k++) {
    if (!isPlay(r, k)) continue;
    const { year } = localParts(r.events.t[k], r.timezone.deviceZone);
    plays.set(year, (plays.get(year) ?? 0) + 1);
  }
  return Object.keys(r.monthsWithData)
    .map(Number)
    .map((year) => ({ year, plays: plays.get(year) ?? 0 }))
    .filter((y) => y.plays >= TOO_LITTLE_PLAYS)
    .sort((a, b) => b.year - a.year);
}

/**
 * Channels counted as music only by a guess (rules 4 and 5: not a "- Topic"
 * channel, not YouTube Music), the most played in `year` first, at most
 * `limit`. Excluded channels are always listed, so they can be restored.
 * Channels without an ID are left out: an exclusion is stored by ID.
 */
export function suspectChannels(r: ExtractResult, year: number, limit = SUSPECT_LIMIT): SuspectChannel[] {
  const ev = r.events;
  const counts = new Map<number, number>();
  for (let k = 0; k < ev.t.length; k++) {
    const ch = ev.channel[k];
    if ((ev.rule[k] !== 4 && ev.rule[k] !== 5) || ch < 0 || ev.deleted[k] || !r.channels[ch]?.id) continue;
    if (!counts.has(ch)) counts.set(ch, 0);
    if (isPlay(r, k) && localParts(ev.t[k], r.timezone.deviceZone).year === year) counts.set(ch, counts.get(ch)! + 1);
  }
  const excluded = new Set(r.exclusions.channels);
  const all = [...counts].map(([ch, plays]) => ({ id: r.channels[ch].id, name: r.channels[ch].name, plays, excluded: excluded.has(r.channels[ch].id) }));
  const byPlays = (a: SuspectChannel, b: SuspectChannel) => b.plays - a.plays || a.name.localeCompare(b.name);
  const top = all.filter((c) => c.plays > 0).sort(byPlays).slice(0, limit);
  const shown = new Set(top.map((c) => c.id));
  const restorable = all.filter((c) => c.excluded && !shown.has(c.id)).sort(byPlays);
  return [...top, ...restorable];
}
