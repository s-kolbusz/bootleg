/**
 * Data for the new cards (spec etap 3, ch. 5 and 6). Batch 1: most-loyal,
 * loop-of-year, comebacks, rise and drop. Batch 2: first-track, top-guest,
 * year-long-track, long-forms and searched. Pure: built from the extraction's
 * music entries over the whole history, so a script can call
 * `historyCardsFromExtract` on a stored result to check the control numbers.
 *
 * A play is an entry of kind play, loop or long (never skip), counted once.
 * Days and months are local (device zone), as in the dataset.
 */
import { artistKey } from "../extract/artist";
import { deviceOffsetMin } from "../extract/time";
import type { Kind } from "../extract/timing";
import type { ExtractResult } from "../extract/types";
import type {
  ComebackArtist,
  FirstTrack,
  GuestArtist,
  LongFormItem,
  LongForms,
  LoopOfYear,
  LoyalArtist,
  MostLoyal,
  Searched,
  SearchedArtist,
  TopGuests,
  YearLongSong,
  YearLongTrack,
  YearShift,
  YearShifts,
} from "../../types/wrapped";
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
  /** Local "HH:MM". */
  time: string;
  /** Guests named on the recording (`recordings.guests`). */
  guests: string[];
  /** Name of the channel the entry was played on ("" when unknown). */
  channel: string;
  listenedSec: number;
  /** Known length of the recording; null when it is only estimated. */
  durationSec: number | null;
}

/** A confirmed search (`ExtractResult.searches`) with the artist's name. */
export interface HistorySearch {
  artist: string;
  tsMs: number;
}

export interface HistoryCards {
  most_loyal: MostLoyal;
  loop_of_year: LoopOfYear | null;
  comebacks: ComebackArtist[];
  rise: YearShifts;
  drop: YearShifts;
  first_track: FirstTrack | null;
  top_guest: TopGuests;
  year_long_track: YearLongTrack | null;
  long_forms: LongForms;
  searched: Searched;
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
      time: iso.slice(11, 16),
      guests: rec.guests,
      channel: ch >= 0 ? r.channels[ch].name : "",
      listenedSec: ev.listenedSec[k],
      durationSec: rec.durationSec,
    });
  }
  return out;
}

/** The extraction's confirmed searches by artist name. */
export function historySearchesOf(r: ExtractResult): HistorySearch[] {
  return r.searches.filter((s) => r.artists[s.artist]).map((s) => ({ artist: r.artists[s.artist].name, tsMs: s.t }));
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

/*
 * Batch 2 (spec etap 3, ch. 5).
 */

const inYear = (plays: HistoryEvent[], year: number) => plays.filter((e) => e.year === year);
const monthOf = (e: HistoryEvent) => Number(e.month.slice(5, 7)) - 1;
const byCount = <K extends string>(m: Map<K, number>) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
/** rank = 1 + artists with more plays */
function artistRanks(plays: HistoryEvent[]): { plays: Map<string, number>; rank: (name: string) => number } {
  const m = new Map<string, number>();
  for (const e of plays) inc(m, e.artist);
  const sorted = [...m.values()].sort((a, b) => b - a);
  return { plays: m, rank: (name) => 1 + sorted.findIndex((k) => k <= (m.get(name) ?? 0)) };
}

/** `plays`: the year's plays, oldest first. */
function firstTrack(plays: HistoryEvent[], year: number): FirstTrack | null {
  const first = plays[0];
  if (!first || first.day > `${year}-01-${String(T.firstTrack.days).padStart(2, "0")}`) return null;
  const song = plays.filter((e) => e.song === first.song);
  const by_month = Array(12).fill(0);
  for (const e of song) by_month[monthOf(e)]++;
  const day = plays.filter((e) => e.day === first.day);
  const artists = artistRanks(plays);
  const artist_by_month = Array(12).fill(0);
  for (const e of plays) if (e.artist === first.artist) artist_by_month[monthOf(e)]++;
  const next = plays[1];
  const artistNext = plays.slice(1).find((e) => e.artist === first.artist);
  return {
    title: first.title,
    artist: first.artist,
    cover: null,
    date: first.day,
    time: first.time,
    later_plays: song.length - 1,
    last_play: song[song.length - 1].day,
    by_month,
    artist_plays: artists.plays.get(first.artist) ?? 0,
    artist_rank: artists.rank(first.artist),
    first_day: day.slice(0, 4).map((e) => ({ title: e.title, artist: e.artist, time: e.time })),
    first_day_plays: day.length,
    artist_by_month,
    next_play: next ? { title: next.title, artist: next.artist, date: next.day, time: next.time } : null,
    artist_next: artistNext ? { title: artistNext.title, date: artistNext.day, time: artistNext.time } : null,
  };
}

function topGuests(plays: HistoryEvent[]): TopGuests {
  // a guest written two ways is one guest; an artist the listener also plays keeps that artist's spelling
  const artistName = new Map<string, string>();
  const own = new Map<string, number>();
  for (const e of plays) {
    const k = artistKey(e.artist);
    artistName.set(k, e.artist);
    inc(own, k);
  }
  const guests = new Map<string, { spellings: Map<string, number>; plays: number; songs: Map<string, { title: string; artist: string; plays: number }>; hosts: Map<string, number> }>();
  let guest_plays = 0;
  for (const e of plays) {
    const main = artistKey(e.artist);
    const keys = new Map<string, string>();
    for (const g of e.guests) {
      const k = artistKey(g);
      // spec ch. 5: only recordings where the guest is not the main artist
      if (k && k !== main && !keys.has(k)) keys.set(k, g);
    }
    if (keys.size > 0) guest_plays++;
    for (const [k, spelled] of keys) {
      const g = guests.get(k) ?? guests.set(k, { spellings: new Map(), plays: 0, songs: new Map(), hosts: new Map() }).get(k)!;
      g.plays++;
      inc(g.spellings, spelled);
      inc(g.hosts, e.artist);
      const s = g.songs.get(e.song) ?? g.songs.set(e.song, { title: e.title, artist: e.artist, plays: 0 }).get(e.song)!;
      s.plays++;
    }
  }
  const list: GuestArtist[] = [...guests]
    .map(([k, g]) => ({
      name: artistName.get(k) ?? byCount(g.spellings)[0][0],
      image: null,
      plays: g.plays,
      tracks: g.songs.size,
      hosts: byCount(g.hosts).slice(0, 3).map(([name, n]) => ({ name, image: null, plays: n })),
      host_count: g.hosts.size,
      top_tracks: [...g.songs.values()].sort((a, b) => b.plays - a.plays || a.title.localeCompare(b.title)).slice(0, 3),
      own_plays: own.get(k) ?? 0,
    }))
    .sort((a, b) => b.plays - a.plays || b.tracks - a.tracks || a.name.localeCompare(b.name))
    .slice(0, 4);
  return { guest_plays, guest_share_pct: plays.length ? Math.round((100 * guest_plays) / plays.length) : 0, guests: list };
}

function yearLongTrack(plays: HistoryEvent[]): YearLongTrack | null {
  if (plays.length === 0) return null;
  const songs = new Map<string, { by_month: number[]; plays: number; titles: Map<string, number>; first: string; last: string }>();
  const yearMonths = new Set<number>();
  for (const e of plays) {
    yearMonths.add(monthOf(e));
    const s = songs.get(e.song) ?? songs.set(e.song, { by_month: Array(12).fill(0), plays: 0, titles: new Map(), first: e.day, last: e.day }).get(e.song)!;
    s.by_month[monthOf(e)]++;
    s.plays++;
    s.last = e.day;
    inc(s.titles, `${e.artist}\u0000${e.title}`);
  }
  const monthsOf = (b: number[]) => b.filter((n) => n > 0).length;
  // spec ch. 5: months first, plays break the tie
  const ranked = [...songs].map(([key, s]) => ({ key, s, months: monthsOf(s.by_month) })).sort((a, b) => b.months - a.months || b.s.plays - a.s.plays || a.key.localeCompare(b.key));
  const song = ({ s, months }: (typeof ranked)[number]): YearLongSong => {
    // the version played most names the song
    const [artist, title] = byCount(s.titles)[0][0].split("\u0000");
    return { title, artist, cover: null, months, plays: s.plays, by_month: s.by_month };
  };
  const top = ranked[0];
  let streak = 0;
  let run = 0;
  for (const n of top.s.by_month) {
    run = n > 0 ? run + 1 : 0;
    streak = Math.max(streak, run);
  }
  return { ...song(top), months_in_year: yearMonths.size, first_play: top.s.first, last_play: top.s.last, longest_streak: streak, runners: ranked.slice(1, 3).map(song) };
}

function longForms(plays: HistoryEvent[]): LongForms {
  const long = plays.filter((e) => e.kind === "long");
  const sets = new Map<string, LongFormItem & { sec: number }>();
  const channels = new Map<string, number>();
  const by_month = Array(12).fill(0);
  let sec = 0;
  for (const e of long) {
    const s =
      sets.get(e.song) ??
      sets.set(e.song, { title: e.title, artist: e.artist, channel: e.channel, length_min: Math.round((e.durationSec ?? e.listenedSec) / 60), plays: 0, listened_min: 0, last_day: e.day, sec: 0 }).get(e.song)!;
    s.plays++;
    s.sec += e.listenedSec;
    s.last_day = e.day;
    sec += e.listenedSec;
    by_month[monthOf(e)]++;
    if (e.channel) inc(channels, e.channel);
  }
  const items = [...sets.values()]
    .sort((a, b) => b.sec - a.sec || b.plays - a.plays || a.title.localeCompare(b.title))
    .slice(0, 4)
    .map(({ sec: listened, ...s }) => ({ ...s, listened_min: Math.round(listened / 60) }));
  const top = byCount(channels)[0];
  return { count: long.length, distinct: sets.size, minutes: Math.round(sec / 60), items, top_channel: top ? { name: top[0], plays: top[1] } : null, by_month };
}

/** `allPlays`: every play of the history, oldest first; a search counts in the year of the play it led to. */
function searched(allPlays: HistoryEvent[], year: number, searches: HistorySearch[]): Searched {
  const byArtist = new Map<string, HistoryEvent[]>();
  for (const e of allPlays) (byArtist.get(e.artist) ?? byArtist.set(e.artist, []).get(e.artist)!).push(e);
  const yearPlays = new Map<string, number>();
  for (const e of allPlays) if (e.year === year) inc(yearPlays, e.artist);
  const artists = new Map<string, { searches: number; tracks: Map<string, number>; last: string }>();
  const times = new Set<number>();
  const days = new Map<string, Set<number>>();
  const by_month = Array(12).fill(0);
  for (const s of [...searches].sort((a, b) => a.tsMs - b.tsMs)) {
    // the play that confirmed it: the artist's first play within the window, among the plays the cards count
    const hit = (byArtist.get(s.artist) ?? []).find((e) => e.tsMs > s.tsMs && e.tsMs - s.tsMs <= T.searched.confirmMs);
    if (!hit || hit.year !== year) continue;
    const a = artists.get(s.artist) ?? artists.set(s.artist, { searches: 0, tracks: new Map(), last: hit.day }).get(s.artist)!;
    a.searches++;
    a.last = hit.day;
    inc(a.tracks, hit.title);
    // one query that matched two artists is one search
    if (!times.has(s.tsMs)) {
      times.add(s.tsMs);
      by_month[monthOf(hit)]++;
      (days.get(hit.day) ?? days.set(hit.day, new Set()).get(hit.day)!).add(s.tsMs);
    }
  }
  const list: SearchedArtist[] = [...artists]
    .map(([name, a]) => ({ name, image: null, searches: a.searches, track: byCount(a.tracks)[0][0], plays: yearPlays.get(name) ?? 0, last_search: a.last }))
    .sort((a, b) => b.searches - a.searches || b.plays - a.plays || a.name.localeCompare(b.name));
  const busiest = [...days].map(([date, set]) => ({ date, count: set.size })).sort((a, b) => b.count - a.count || a.date.localeCompare(b.date))[0];
  return { count: times.size, distinct_artists: list.length, artists: list.slice(0, 4), by_month, busiest_day: busiest ?? null };
}

/** The ten cards' data for `year`. `monthsWithData`: year → months with any data in the export (`ExtractResult.monthsWithData`). */
export function computeHistoryCards(events: HistoryEvent[], year: number, monthsWithData: Record<number, number>, searches: HistorySearch[] = []): HistoryCards {
  const plays = events.filter(isPlay);
  const ordered = [...plays].sort((a, b) => a.tsMs - b.tsMs);
  const yearPlays = inYear(ordered, year);
  return {
    most_loyal: mostLoyal(plays, Object.values(monthsWithData).reduce((s, n) => s + n, 0)),
    loop_of_year: loopOfYear(plays, year),
    comebacks: comebacks(plays, year),
    ...yearShifts(plays, year, monthsWithData),
    first_track: firstTrack(yearPlays, year),
    top_guest: topGuests(yearPlays),
    year_long_track: yearLongTrack(yearPlays),
    long_forms: longForms(yearPlays),
    searched: searched(ordered, year, searches),
  };
}


/**
 * The ten cards straight from a stored extraction result, for scripts that
 * check the control numbers (spec ch. 5 and 6) on a real export.
 * Default year: the result's summary year; default: regular YouTube counted.
 */
export function historyCardsFromExtract(r: ExtractResult, opts: { year?: number; includeRegularYt?: boolean } = {}): HistoryCards {
  return computeHistoryCards(historyEventsOf(r, { includeRegularYt: opts.includeRegularYt ?? true }), opts.year ?? r.summaryYear, r.monthsWithData, historySearchesOf(r));
}
