/**
 * Data for the new cards of batch 1 (spec etap 3, ch. 5 and 6): most-loyal,
 * loop-of-year, comebacks, rise and drop. Pure: built from the extraction's
 * music entries over the whole history, so a script can call
 * `historyCardsFromExtract` on a stored result to check the control numbers.
 *
 * A play is an entry of kind play, loop or long (never skip), counted once.
 * Days and months are local (device zone), as in the dataset.
 */
import { deviceOffsetMin } from "../extract/time";
import type { Kind } from "../extract/timing";
import type { ExtractResult } from "../extract/types";
import type { ComebackArtist, LoopOfYear, LoyalArtist, MostLoyal, YearShift, YearShifts } from "../../types/wrapped";
import { T } from "./thresholds";

export interface HistoryEvent {
  tsMs: number;
  /** Local year, "YYYY-MM" and "YYYY-MM-DD". */
  year: number;
  month: string;
  day: string;
  artist: string;
  /** The played recording's intent score (intent.ts), 0..1. */
  recordingIntent: number;
  /** Song key: versions of one song count together. */
  song: string;
  /** Display title, the same as the dataset's (version in brackets). */
  title: string;
  kind: Kind;
  loopCount: number;
}

export interface HistoryCards {
  most_loyal: MostLoyal;
  loop_of_year: LoopOfYear | null;
  comebacks: ComebackArtist[];
  rise: YearShifts;
  drop: YearShifts;
}

/**
 * Music entries of the whole history, with the same filters as the adapter
 * that feeds the dataset (deleted, no artist, the regular-YouTube switch,
 * excluded channels), so the new cards count what the rankings count.
 */
export function historyEventsOf(r: ExtractResult, opts: { includeRegularYt: boolean }): HistoryEvent[] {
  const ev = r.events;
  const zone = r.timezone.deviceZone;
  const excluded = new Set(r.exclusions.channels);
  const songOf = new Map<number, string>();
  r.songs.forEach((s) => s.recordings.forEach((i) => songOf.set(i, s.key)));
  const out: HistoryEvent[] = [];
  for (let k = 0; k < ev.t.length; k++) {
    if (ev.deleted[k] || ev.artist[k] < 0 || ev.recording[k] < 0) continue;
    if (!opts.includeRegularYt && ev.rule[k] !== 1) continue;
    const ch = ev.channel[k];
    if (ch >= 0 && excluded.has(r.channels[ch].id)) continue;
    const t = ev.t[k];
    const iso = new Date(t + deviceOffsetMin(zone, t) * 60000).toISOString();
    const rec = r.recordings[ev.recording[k]];
    const artist = r.artists[ev.artist[k]];
    out.push({
      tsMs: t,
      year: Number(iso.slice(0, 4)),
      month: iso.slice(0, 7),
      day: iso.slice(0, 10),
      artist: artist.name,
      recordingIntent: rec.intent,
      song: songOf.get(ev.recording[k]) ?? rec.key,
      title: rec.version ? `${rec.title} (${rec.version})` : rec.title,
      kind: ev.kind[k],
      loopCount: ev.loopCount[k],
    });
  }
  return out;
}

const isPlay = (e: HistoryEvent) => e.kind !== "skip";
const dayNumber = (iso: string) => Math.round(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86400000);
const inc = <K>(m: Map<K, number>, k: K, by = 1) => m.set(k, (m.get(k) ?? 0) + by);

/** Spec ch. 5: the smaller of gain / 200 and factor / 2, so both conditions must hold for 1. */
export function riseInterest(a: Pick<YearShift, "prev_plays" | "plays">): number {
  if (a.prev_plays <= 0) return 0;
  return Math.max(0, Math.min((a.plays - a.prev_plays) / T.rise.minGain, a.plays / a.prev_plays / T.rise.minFactor));
}

/** Spec ch. 5: the smaller of fall % / 70 and fall / 40. */
export function dropInterest(a: Pick<YearShift, "prev_plays" | "plays">): number {
  if (a.prev_plays <= 0) return 0;
  const fall = a.prev_plays - a.plays;
  return Math.max(0, Math.min((100 * fall) / a.prev_plays / T.drop.minFallPct, fall / T.drop.minFall));
}

const monthIndex = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1;

/** The most "YYYY-MM" months in a row in the list. */
function longestMonthRun(months: string[]): number {
  const idx = months.map(monthIndex).sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  idx.forEach((m, i) => {
    run = i > 0 && m === idx[i - 1] + 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

function mostLoyal(plays: HistoryEvent[], monthsWithData: number): MostLoyal {
  const monthPlays = new Map<string, Map<string, number>>();
  const total = new Map<string, number>();
  const perYear = new Map<string, Map<number, number>>();
  let firstYear = Infinity;
  let lastYear = -Infinity;
  for (const e of plays) {
    const m = monthPlays.get(e.artist) ?? monthPlays.set(e.artist, new Map()).get(e.artist)!;
    inc(m, e.month);
    inc(total, e.artist);
    inc(perYear.get(e.artist) ?? perYear.set(e.artist, new Map()).get(e.artist)!, e.year);
    firstYear = Math.min(firstYear, e.year);
    lastYear = Math.max(lastYear, e.year);
  }
  const ranked = [...monthPlays]
    .map(([name, m]) => ({ name, months: [...m.values()].filter((n) => n >= T.mostLoyal.monthPlays).length, plays: total.get(name) ?? 0 }))
    .filter((a) => a.months > 0)
    .sort((a, b) => b.months - a.months || b.plays - a.plays || a.name.localeCompare(b.name))
    .slice(0, 4);
  const artists: LoyalArtist[] = ranked.map((a) => {
    const y = perYear.get(a.name)!;
    const by_year: LoyalArtist["by_year"] = [];
    for (let year = firstYear; year <= lastYear; year++) by_year.push({ year, plays: y.get(year) ?? 0 });
    const counted = [...monthPlays.get(a.name)!];
    return {
      name: a.name,
      image: null,
      months: a.months,
      plays: a.plays,
      by_year,
      longest_streak: longestMonthRun(counted.filter(([, n]) => n >= T.mostLoyal.monthPlays).map(([m]) => m)),
      first_month: counted.map(([m]) => m).sort()[0],
    };
  });
  return { months_with_data: monthsWithData, artists };
}

function loopOfYear(plays: HistoryEvent[], year: number): LoopOfYear | null {
  const songs = new Map<string, { extra: number; days: Map<string, number>; titles: Map<string, number>; artist: string; title: string; run: number; runDay: string }>();
  let anyRun = false;
  for (const e of plays) {
    if (e.year !== year || e.loopCount < 2) continue;
    const extra = e.loopCount - 1;
    if (extra >= T.loopOfYear.minExtraInRun) anyRun = true;
    const s = songs.get(e.song) ?? songs.set(e.song, { extra: 0, days: new Map(), titles: new Map(), artist: e.artist, title: e.title, run: 0, runDay: "" }).get(e.song)!;
    s.extra += extra;
    if (e.loopCount > s.run) {
      s.run = e.loopCount;
      s.runDay = e.day;
    }
    inc(s.days, e.day, extra);
    inc(s.titles, `${e.artist}\u0000${e.title}`, extra);
  }
  if (!anyRun) return null;
  const [, top] = [...songs].sort((a, b) => b[1].extra - a[1].extra || b[1].days.size - a[1].days.size || a[0].localeCompare(b[0]))[0];
  // the version looped most names the song
  const [artist, title] = [...top.titles].sort((a, b) => b[1] - a[1])[0][0].split("\u0000");
  const [best_day, best_day_extra] = [...top.days].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return { title, artist, cover: null, extra_plays: top.extra, loop_days: top.days.size, best_day, best_day_extra, loop_dates: [...top.days.keys()].sort(), longest_run: top.run, longest_run_day: top.runDay };
}

function comebacks(plays: HistoryEvent[], year: number): ComebackArtist[] {
  /** artist → day → some recording played that day has intent above the minimum */
  const days = new Map<string, Map<string, boolean>>();
  const yearPlays = new Map<string, number>();
  /** artist → day → title → plays, for the return day */
  const dayTitles = new Map<string, Map<string, Map<string, number>>>();
  for (const e of plays) {
    const dt = dayTitles.get(e.artist) ?? dayTitles.set(e.artist, new Map()).get(e.artist)!;
    inc(dt.get(e.day) ?? dt.set(e.day, new Map()).get(e.day)!, e.title);
    const d = days.get(e.artist) ?? days.set(e.artist, new Map()).get(e.artist)!;
    d.set(e.day, (d.get(e.day) ?? false) || e.recordingIntent > T.comebacks.minIntent);
    if (e.year === year) inc(yearPlays, e.artist);
  }
  const out: ComebackArtist[] = [];
  for (const [name, byDay] of days) {
    const sorted = [...byDay.keys()].sort();
    const returnDates: string[] = [];
    let longest = 0;
    let longestDay = "";
    for (let i = 1; i < sorted.length; i++) {
      if (Number(sorted[i].slice(0, 4)) !== year || !byDay.get(sorted[i])) continue;
      // days without a play between the two play days
      const without = dayNumber(sorted[i]) - dayNumber(sorted[i - 1]) - 1;
      if (without < T.comebacks.gapDays) continue;
      returnDates.push(sorted[i]);
      if (without > longest) {
        longest = without;
        longestDay = sorted[i];
      }
    }
    if (returnDates.length > 0 && (yearPlays.get(name) ?? 0) >= T.comebacks.minYearPlays) {
      const titles = [...dayTitles.get(name)!.get(longestDay)!].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      out.push({
        name,
        image: null,
        returns: returnDates.length,
        longest_gap_days: longest,
        longest_gap_return: longestDay,
        plays: yearPlays.get(name) ?? 0,
        return_dates: returnDates,
        return_day_plays: titles.reduce((n, [, k]) => n + k, 0),
        return_track: titles[0][0],
      });
    }
  }
  // the longest break leads; the number of returns only breaks ties (regularity is card 11's, spec ch. 9)
  return out.sort((a, b) => b.longest_gap_days - a.longest_gap_days || b.returns - a.returns || a.name.localeCompare(b.name)).slice(0, 3);
}

function yearShifts(plays: HistoryEvent[], year: number, monthsWithData: Record<number, number>): { rise: YearShifts; drop: YearShifts } {
  const now = new Map<string, number>();
  const before = new Map<string, number>();
  const byMonth = new Map<string, { prev: number[]; now: number[] }>();
  for (const e of plays) {
    if (e.year !== year && e.year !== year - 1) continue;
    inc(e.year === year ? now : before, e.artist);
    const m = byMonth.get(e.artist) ?? byMonth.set(e.artist, { prev: Array(12).fill(0), now: Array(12).fill(0) }).get(e.artist)!;
    (e.year === year ? m.now : m.prev)[Number(e.month.slice(5, 7)) - 1]++;
  }
  const previous_year = before.size > 0;
  // rank = 1 + artists with more plays that year
  const rankIn = (m: Map<string, number>) => {
    const sorted = [...m.values()].sort((a, b) => b - a);
    return (name: string) => {
      const n = m.get(name) ?? 0;
      return n > 0 ? 1 + sorted.findIndex((k) => k <= n) : null;
    };
  };
  const rankNow = rankIn(now);
  const rankBefore = rankIn(before);
  const shifts: YearShift[] = [...before].map(([name, prev_plays]) => ({
    name,
    image: null,
    prev_plays,
    plays: now.get(name) ?? 0,
    by_month: byMonth.get(name)!,
    prev_rank: rankBefore(name),
    rank: rankNow(name),
  }));
  const rank = (score: (a: YearShift) => number) => (a: YearShift, b: YearShift) =>
    score(b) - score(a) || Math.abs(b.plays - b.prev_plays) - Math.abs(a.plays - a.prev_plays) || a.name.localeCompare(b.name);
  const rise = shifts.filter((a) => a.prev_plays >= T.rise.minPrevPlays && a.plays > a.prev_plays).sort(rank(riseInterest)).slice(0, 3);
  const drop = shifts.filter((a) => a.prev_plays >= T.drop.minPrevPlays && a.plays < a.prev_plays).sort(rank(dropInterest)).slice(0, 3);
  const months = { prev: monthsWithData[year - 1] ?? 0, now: monthsWithData[year] ?? 0 };
  return { rise: { previous_year, artists: rise, months }, drop: { previous_year, artists: drop, months } };
}

/** The five cards' data for `year`. `monthsWithData`: year → months with any data in the export (`ExtractResult.monthsWithData`). */
export function computeHistoryCards(events: HistoryEvent[], year: number, monthsWithData: Record<number, number>): HistoryCards {
  const plays = events.filter(isPlay);
  return {
    most_loyal: mostLoyal(plays, Object.values(monthsWithData).reduce((s, n) => s + n, 0)),
    loop_of_year: loopOfYear(plays, year),
    comebacks: comebacks(plays, year),
    ...yearShifts(plays, year, monthsWithData),
  };
}


/**
 * The five cards straight from a stored extraction result, for scripts that
 * check the control numbers (spec ch. 5 and 6) on a real export.
 * Default year: the result's summary year; default: regular YouTube counted.
 */
export function historyCardsFromExtract(r: ExtractResult, opts: { year?: number; includeRegularYt?: boolean } = {}): HistoryCards {
  return computeHistoryCards(historyEventsOf(r, { includeRegularYt: opts.includeRegularYt ?? true }), opts.year ?? r.summaryYear, r.monthsWithData);
}
