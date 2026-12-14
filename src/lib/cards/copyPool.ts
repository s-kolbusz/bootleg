/**
 * The text pool (spec etap 3, ch. 10; U8, U9): a card's text slots are filled
 * from a pool of variants, picked for this listener. The pool itself lives in
 * `src/i18n/pool.pl.ts` and `pool.en.ts` and is written by another process;
 * this module only picks. A slot with no pick keeps the card's own text.
 *
 * A VARIANT
 *
 *   { card: "top-guest", slot: "headline", tone: "both", when: { plays: { min: 50 } }, weight: 2,
 *     text: "{guest}: {plays} {plays|raz|razy|razy} w cudzych utworach" }
 *
 *   card    a middle card's id (`CARD_COPY` below lists them)
 *   slot    one of that card's slots
 *   tone    "classic", "roast" or "both"
 *   when    conditions on the card's facts; all of them must hold, {} always holds
 *   weight  how well it fits; the highest matching weight wins
 *   text    the text, with placeholders
 *
 * WHEN: `{ fact: condition, ... }`. A fact the listener has no value for never matches.
 *
 *   true / false                 a yes/no fact is exactly that          { sameAsCard11: true }
 *   12  or  "techno"             a number or a word is exactly that     { topGenre: "techno" }
 *   { min: 5 }  { max: 9 }       a number in a range, ends included     { nightSharePct: { min: 20 } }
 *   { min: 5, max: 9 }
 *   { in: ["techno", "house"] }  one of a list (numbers or words)       { topGenre: { in: ["techno", "house"] } }
 *
 * TEXT
 *
 *   {name}          the value of a number, decimal, year or text fact. Numbers are written
 *                   the way the cards write them ("12 345" in Polish, "12,345" in English).
 *   {name|a|b|c}    Polish: the word form for the number `name`, through `plPlural`
 *                   (1 | 2–4 | 5 and more): "{n} {n|odsłuch|odsłuchy|odsłuchów}".
 *   {name|a|b}      English: singular | plural, through `enPlural`: "{n} {n|play|plays}".
 *
 *   Plural forms need a whole number: a decimal fact ({hours}) cannot take them.
 *   A variant whose placeholder has no value for this listener is not eligible.
 *   Hours have no value under one hour, where the cards write minutes: use {minutes} there.
 *
 * THE CHOICE (`chooseCopy`), one pass over the shown cards in story order:
 *   1. variants of the card, slot and tone whose `when` holds and whose text can be filled;
 *   2. the highest weight first;
 *   3. equal weights in an order set by a hash of the listener (year, top 3 artists,
 *      plays in the year) mixed with card, slot and the variant's text;
 *   4. a text already used in this result is skipped;
 *   5. nothing left: the slot is absent from the result and the card keeps its own text.
 */
import {
  enPlural,
  hasQuietNights,
  historyYears,
  isReturningArtist,
  loopMatchesCard09,
  loyalMatchesCard11,
  yearLongMatchesCard08,
} from "../../cards/cardData";
import { POOL_EN } from "../../i18n/pool.en";
import { POOL_PL } from "../../i18n/pool.pl";
import type { Lang, Tone, WrappedDataset } from "../../types/wrapped";
import { fmtDateShort, fmtDec, fmtNum, formatMicrogenreLabel, plPlural } from "../i18n";

export type Condition = boolean | number | string | { min?: number; max?: number } | { in: (number | string)[] };

export interface CopyVariant {
  card: string;
  slot: string;
  tone: Tone | "both";
  when: Record<string, Condition>;
  weight: number;
  text: string;
}

/** The picked text of one card: slot → text. A slot that is absent keeps the card's own text. */
export type SlotCopy = Partial<Record<string, string>>;
/** The picked texts of one result: card id → slot → text. */
export type CopyChoice = Partial<Record<string, SlotCopy>>;

export type FactValue = number | string | boolean | null;
export type Facts = Record<string, FactValue>;

/**
 * What a fact is:
 *   number  a whole number; `when` (exact, range, list), `{name}` and plural forms
 *   decimal a number that can have a fraction (hours, some shares); `when` and `{name}`, no plural forms
 *   year    a number written without digit grouping ("2026"); `when` and `{name}`
 *   flag    yes/no; `when` only
 *   word    a fixed, language-independent word; `when` only (exact, list)
 *   text    a name or a date in the card's language; `{name}` only
 */
export type FactKind = "number" | "decimal" | "year" | "flag" | "word" | "text";

export interface CardCopyDef {
  /** Slot → the longest text that fits, in characters, after the placeholders are filled. */
  slots: Record<string, number>;
  /** The card's own facts, on top of `COMMON_FACTS`. */
  facts: Record<string, FactKind>;
}

/** Facts every card has. */
export const COMMON_FACTS: Record<string, FactKind> = {
  year: "year",
  yearPlays: "number",
  topArtist: "text",
  topGenre: "word",
  nightSharePct: "decimal",
  firstYear: "flag",
};

/** Slots and facts of the 20 middle cards (intro and summary take no pool text). */
export const CARD_COPY: Record<string, CardCopyDef> = {
  "first-track": {
    slots: { headline: 64, sub: 120 },
    facts: { title: "text", artist: "text", date: "text", hour: "number", laterPlays: "number", replayed: "flag", months: "number", artistRank: "number", firstDayPlays: "number" },
  },
  minutes: {
    slots: { sub: 120 },
    facts: { minutes: "number", hours: "number", nonstopDays: "number", hoursPerDay: "decimal", minutesPerDay: "number", activeDays: "number", ytmMinutes: "number", ytMinutes: "number", peakMonth: "text", peakMonthNo: "number" },
  },
  microgenres: {
    slots: { sub: 110 },
    facts: { scenes: "number", artists: "number", ghostingPct: "number", scene: "text", sceneId: "word" },
  },
  cities: {
    slots: { headline: 56 },
    facts: { cities: "number", city: "text", city2: "text", cityId: "word", mappedPct: "decimal", quietNights: "flag", nightPlays: "number", peakHour: "number" },
  },
  eras: {
    slots: { headline: 40 },
    facts: { seasons: "number", listeningAge: "number", freshPct: "number", throwbackArtist: "text", throwbackYear: "year" },
  },
  "long-forms": {
    slots: { headline: 64, sub: 120 },
    facts: { count: "number", distinct: "number", minutes: "number", hours: "decimal", avgMinutes: "number", title: "text", channel: "text" },
  },
  "top-artist": {
    slots: { sub: 130 },
    facts: { artist: "text", plays: "number", activeDays: "number", hours: "decimal", minutes: "number", sharePct: "decimal", returning: "flag", genre: "text", track: "text" },
  },
  "top-artists": {
    slots: { headline: 48 },
    facts: { count: "number", artist: "text", artist2: "text", artists: "number", top10SharePct: "decimal" },
  },
  "top-guest": {
    slots: { headline: 64, sub: 120 },
    facts: { guest: "text", plays: "number", tracks: "number", hosts: "number", host: "text", ownPlays: "number", guestOnly: "flag", guestSharePct: "decimal" },
  },
  "top-tracks": {
    slots: { headline: 48 },
    facts: { count: "number", title: "text", artist: "text", plays: "number", days: "number" },
  },
  "year-long-track": {
    slots: { headline: 64, sub: 120 },
    facts: { title: "text", artist: "text", months: "number", monthsInYear: "number", missed: "number", plays: "number", streak: "number", sameAsCard08: "flag", tied: "flag" },
  },
  searched: {
    slots: { headline: 64, sub: 120 },
    facts: { artist: "text", searches: "number", count: "number", artists: "number", track: "text" },
  },
  obsessions: {
    slots: { headline: 48, marathonSub: 48 },
    facts: { date: "text", hours: "decimal", minutes: "number", tracks: "number", hasSession: "flag", shortSession: "flag", streakDays: "number", marathonArtist: "text", marathonPlays: "number" },
  },
  "loop-of-year": {
    slots: { headline: 64, sub: 120 },
    facts: { title: "text", artist: "text", extraPlays: "number", loopDays: "number", bestDayExtra: "number", longestRun: "number", sameAsCard09: "flag" },
  },
  comebacks: {
    slots: { headline: 64, sub: 120 },
    facts: { artist: "text", returns: "number", gapDays: "number", plays: "number", date: "text" },
  },
  personality: {
    slots: { sub: 110, redFlag: 120, greenFlag: 120 },
    facts: { code: "word", archetype: "text", topTrack: "text", artists: "number", onePlayArtists: "number", brutalSkips: "number", completionPct: "decimal", top10SharePct: "decimal", ghostingPct: "number" },
  },
  rise: {
    slots: { headline: 64, sub: 120 },
    facts: { artist: "text", plays: "number", prevPlays: "number", delta: "number", prevYear: "year", rank: "number", prevRank: "number" },
  },
  drop: {
    slots: { headline: 64, sub: 120 },
    facts: { artist: "text", plays: "number", prevPlays: "number", delta: "number", prevYear: "year", rank: "number", prevRank: "number", silent: "flag" },
  },
  discoveries: {
    slots: { headline: 48 },
    facts: { breakthroughs: "number", newArtist: "text", veterans: "number", veteran: "text", veteranYears: "number", historyYears: "number" },
  },
  "most-loyal": {
    slots: { headline: 64, sub: 120 },
    facts: { artist: "text", months: "number", monthsWithData: "number", sharePct: "number", plays: "number", streak: "number", years: "number", sameAsCard11: "flag" },
  },
};

const text = (s: string | null | undefined): string | null => (s && s.trim() ? s : null);
const round1 = (n: number) => Math.round(n * 10) / 10;
/** Hours the way `fmtHours` writes them: no value under one hour, where the cards write minutes. */
const hoursOrNone = (hours: number) => (hours < 1 ? null : round1(hours));
/** The minutes `fmtHours` writes under one hour. */
const minutesOf = (hours: number) => Math.max(1, Math.round(hours * 60));
const monthName = (month: number, lang: Lang) =>
  new Intl.DateTimeFormat(lang === "pl" ? "pl-PL" : "en-US", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, month - 1, 15)));

type FactsOf = (d: WrappedDataset, lang: Lang) => Facts | null;

function commonFacts(d: WrappedDataset): Facts {
  return {
    year: d.meta.year,
    yearPlays: d.overview.valid_plays,
    topArtist: text(d.top_artists[0]?.name),
    topGenre: text(d.top_artists[0]?.primary_genre_en)?.toLowerCase() ?? null,
    nightSharePct: d.chronobiology.late_night.share_pct,
    firstYear: historyYears(d).length <= 1,
  };
}

/** The card's own facts, from the same fields and rules the card itself reads. null = the card has nothing to show. */
const CARD_FACTS: Record<string, FactsOf> = {
  "first-track": (d, lang) => {
    const f = d.first_track;
    if (!f) return null;
    return {
      title: text(f.title),
      artist: text(f.artist),
      date: text(fmtDateShort(f.date, lang)),
      hour: Number(f.time.slice(0, 2)),
      laterPlays: f.later_plays,
      replayed: f.later_plays > 0,
      months: f.by_month.filter((n) => n > 0).length,
      // the card shows the rank tile only for a rank of 1 or more
      artistRank: f.artist_rank ? f.artist_rank : null,
      firstDayPlays: f.first_day_plays,
    };
  },
  minutes: (d, lang) => {
    const o = d.overview;
    const peak = d.monthly.some((m) => m.plays > 0) ? d.monthly.reduce((best, m) => (m.plays > best.plays ? m : best), d.monthly[0]) : null;
    const peakNo = peak ? Number(peak.month.slice(5, 7)) : null;
    return {
      minutes: o.listened_minutes,
      hours: Math.round(o.listened_hours),
      nonstopDays: Math.round(o.nonstop_days),
      hoursPerDay: hoursOrNone(o.avg_hours_per_active_day),
      minutesPerDay: minutesOf(o.avg_hours_per_active_day),
      activeDays: o.active_days,
      ytmMinutes: o.ytm_minutes ?? o.listened_minutes,
      ytMinutes: o.yt_music_minutes ?? 0,
      peakMonth: peakNo ? monthName(peakNo, lang) : null,
      peakMonthNo: peakNo,
    };
  },
  microgenres: (d, lang) => {
    const top = d.microgenres[0];
    return {
      scenes: d.overview.total_microgenres,
      artists: d.overview.unique_artists,
      ghostingPct: d.competitive.ghosting_pct,
      scene: top ? text(formatMicrogenreLabel(lang === "pl" ? top.label_pl : top.label_en)) : null,
      sceneId: top ? text(top.id) : null,
    };
  },
  cities: (d, lang) => {
    const [a, b] = d.sound_cities;
    return {
      cities: Math.min(3, d.sound_cities.length),
      city: a ? text(lang === "pl" ? a.name_pl : a.name_en) : null,
      city2: b ? text(lang === "pl" ? b.name_pl : b.name_en) : null,
      cityId: a ? text(a.id) : null,
      mappedPct: d.chronobiology.city_mapped_pct,
      quietNights: hasQuietNights(d),
      nightPlays: d.chronobiology.late_night.plays,
      peakHour: d.chronobiology.peak_hour,
    };
  },
  eras: (d) => {
    const tb = d.competitive.oldest_throwback;
    return {
      seasons: d.eras.filter((e) => e.plays > 0).length,
      listeningAge: d.competitive.listening_age > 0 ? d.competitive.listening_age : null,
      freshPct: Math.round(d.overview.fresh_2025_2026_pct),
      throwbackArtist: text(tb?.artist),
      throwbackYear: tb?.year ?? null,
    };
  },
  "long-forms": (d) => {
    const l = d.long_forms;
    if (!l || l.count === 0 || l.items.length === 0) return null;
    return {
      count: l.count,
      distinct: l.distinct,
      minutes: l.minutes,
      // the card writes minutes under one hour
      hours: l.minutes < 60 ? null : round1(l.minutes / 60),
      avgMinutes: Math.round(l.minutes / l.count),
      title: text(l.items[0].title),
      channel: text(l.top_channel?.name),
    };
  },
  "top-artist": (d, lang) => {
    const a = d.top_artists[0];
    if (!a) return null;
    const track = d.top_tracks.find((t) => t.artist === a.name) || d.top_tracks[0];
    return {
      artist: text(a.name),
      plays: a.plays,
      activeDays: a.active_days,
      hours: hoursOrNone(a.hours),
      minutes: a.minutes,
      sharePct: round1((100 * a.plays) / Math.max(1, d.overview.valid_plays)),
      returning: isReturningArtist(a, d.meta.year),
      genre: text(lang === "pl" ? a.primary_genre_pl : a.primary_genre_en),
      track: text(track?.title),
    };
  },
  "top-artists": (d) => {
    const top = d.top_artists.slice(0, 5);
    if (top.length === 0) return null;
    return {
      count: top.length,
      artist: text(top[0].name),
      artist2: text(top[1]?.name),
      artists: d.overview.unique_artists,
      top10SharePct: d.overview.top10_artists_share_pct,
    };
  },
  "top-guest": (d) => {
    const g = d.top_guest;
    const top = g?.guests[0];
    if (!g || !top) return null;
    return {
      guest: text(top.name),
      plays: top.plays,
      tracks: top.tracks,
      hosts: top.host_count,
      host: text(top.hosts[0]?.name),
      ownPlays: top.own_plays,
      guestOnly: top.own_plays === 0,
      guestSharePct: g.guest_share_pct,
    };
  },
  "top-tracks": (d) => {
    const top = d.top_tracks.slice(0, 5);
    if (top.length === 0) return null;
    return {
      count: top.length,
      title: text(top[0].title),
      artist: text(top[0].artist),
      plays: top[0].plays,
      days: top[0].distinct_days || top[0].plays,
    };
  },
  "year-long-track": (d) => {
    const y = d.year_long_track;
    if (!y) return null;
    return {
      title: text(y.title),
      artist: text(y.artist),
      months: y.months,
      monthsInYear: y.months_in_year,
      missed: y.months_in_year - y.months,
      plays: y.plays,
      streak: y.longest_streak,
      sameAsCard08: yearLongMatchesCard08(d),
      tied: y.runners.some((r) => r.months >= y.months),
    };
  },
  searched: (d) => {
    const s = d.searched;
    const top = s?.artists[0];
    if (!s || !top) return null;
    return { artist: text(top.name), searches: top.searches, count: s.count, artists: s.distinct_artists, track: text(top.track) };
  },
  obsessions: (d, lang) => {
    const o = d.obsessions;
    const session = o.longest_sessions?.[0];
    const hours = session ? session.hours : o.peak_day.hours || Math.round(o.peak_day.minutes / 60);
    const marathon = o.artist_marathons[0];
    return {
      date: text(fmtDateShort(session ? session.date : o.peak_day.date, lang)),
      hours: hoursOrNone(hours),
      minutes: minutesOf(hours),
      tracks: session ? session.tracks : o.peak_day.plays,
      hasSession: Boolean(session),
      shortSession: hours < 2,
      streakDays: d.overview.longest_streak_days,
      marathonArtist: text(marathon?.artist),
      marathonPlays: marathon?.plays ?? null,
    };
  },
  "loop-of-year": (d) => {
    const l = d.loop_of_year;
    if (!l) return null;
    return {
      title: text(l.title),
      artist: text(l.artist),
      extraPlays: l.extra_plays,
      loopDays: l.loop_days,
      bestDayExtra: l.best_day_extra,
      longestRun: l.longest_run ?? null,
      sameAsCard09: loopMatchesCard09(d),
    };
  },
  comebacks: (d, lang) => {
    const top = d.comebacks?.[0];
    if (!top) return null;
    return { artist: text(top.name), returns: top.returns, gapDays: top.longest_gap_days, plays: top.plays, date: text(fmtDateShort(top.longest_gap_return, lang)) };
  },
  personality: (d, lang) => {
    const o = d.overview;
    const p = d.listening_personality;
    return {
      code: text(p.code),
      archetype: text(lang === "pl" ? p.pl.title : p.en.title),
      topTrack: text(d.top_tracks[0]?.title),
      artists: o.unique_artists,
      onePlayArtists: o.one_play_artists,
      brutalSkips: o.brutal_skips_5s,
      completionPct: o.completion_rate_pct,
      top10SharePct: o.top10_artists_share_pct,
      ghostingPct: d.competitive.ghosting_pct,
    };
  },
  rise: (d) => yearShiftFacts(d, "rise"),
  drop: (d) => yearShiftFacts(d, "drop"),
  discoveries: (d) => {
    const vets = d.veteran_artists.slice(0, 3);
    return {
      breakthroughs: Math.min(3, d.breakthrough_artists.length),
      newArtist: text(d.breakthrough_artists[0]?.name),
      veterans: vets.length,
      veteran: text(vets[0]?.name),
      veteranYears: vets.length ? Math.max(3, ...vets.map((a) => a.years_count || 0)) : null,
      historyYears: historyYears(d).length,
    };
  },
  "most-loyal": (d) => {
    const loyal = d.most_loyal;
    const top = loyal?.artists[0];
    if (!loyal || !top) return null;
    return {
      artist: text(top.name),
      months: top.months,
      monthsWithData: loyal.months_with_data,
      sharePct: Math.round((100 * top.months) / Math.max(1, loyal.months_with_data)),
      plays: top.plays,
      streak: top.longest_streak ?? null,
      years: top.by_year.length,
      sameAsCard11: loyalMatchesCard11(d),
    };
  },
};

/**
 * Facts a card writes in its own way, which is not the usual number format:
 * card → fact → the text for `{name}`.
 */
const CARD_DISPLAY: Record<string, (d: WrappedDataset, lang: Lang) => Record<string, string>> = {
  // card 06 writes the share as "16,9" in Polish and always with one decimal ("17.0") in English
  "top-artist": (d, lang): Record<string, string> => {
    const a = d.top_artists[0];
    if (!a) return {};
    const share = (a.plays / Math.max(1, d.overview.valid_plays)) * 100;
    return { sharePct: lang === "pl" ? fmtDec(share, lang) : share.toFixed(1) };
  },
};

function yearShiftFacts(d: WrappedDataset, mode: "rise" | "drop"): Facts | null {
  const top = (mode === "rise" ? d.rise : d.drop)?.artists[0];
  if (!top) return null;
  const facts: Facts = {
    artist: text(top.name),
    plays: top.plays,
    prevPlays: top.prev_plays,
    delta: Math.abs(top.plays - top.prev_plays),
    prevYear: d.meta.year - 1,
    rank: top.rank ?? null,
    prevRank: top.prev_rank ?? null,
  };
  if (mode === "drop") facts.silent = top.plays === 0;
  return facts;
}

/**
 * The facts of one card for this listener (common ones included), or null when
 * the card has nothing to show. A "same as card NN" fact is the card's own rule
 * on the data alone, whether or not that other card is in the result.
 */
export function cardFacts(card: string, data: WrappedDataset, lang: Lang): Facts | null {
  const own = Object.hasOwn(CARD_FACTS, card) ? CARD_FACTS[card] : undefined;
  if (!own) return null;
  try {
    const facts = own(data, lang);
    return facts ? { ...commonFacts(data), ...facts } : null;
  } catch {
    // an old or partial dataset missing a field: the card keeps its own text
    return null;
  }
}

/** The kind of a fact on a card, or undefined when the card has no such fact. */
export function factKind(card: string, name: string): FactKind | undefined {
  const def = CARD_COPY[card];
  if (!def) return undefined;
  return Object.hasOwn(def.facts, name) ? def.facts[name] : Object.hasOwn(COMMON_FACTS, name) ? COMMON_FACTS[name] : undefined;
}

/** Does `when` hold for these facts? A condition it cannot read (null, a wrong shape) does not hold. */
export function matches(when: Record<string, Condition>, facts: Facts): boolean {
  if (when === null || typeof when !== "object") return false;
  try {
    return Object.entries(when).every(([name, cond]) => {
      const value = facts[name];
      if (value === null || value === undefined || value === "") return false;
      if (cond === null || cond === undefined) return false;
      if (typeof cond !== "object") return value === cond;
      if ("in" in cond) return Array.isArray(cond.in) && typeof value !== "boolean" && cond.in.includes(value);
      if (typeof value !== "number") return false;
      const { min, max } = cond;
      if (min === undefined && max === undefined) return false;
      if ((min !== undefined && typeof min !== "number") || (max !== undefined && typeof max !== "number")) return false;
      return (min === undefined || value >= min) && (max === undefined || value <= max);
    });
  } catch {
    return false;
  }
}

const TOKEN = /\{([A-Za-z][A-Za-z0-9]*)(?:\|([^{}]*))?\}/g;

/** `{name}` and `{name|forms}` in a text, in order. */
function tokens(template: string): { name: string; forms: string[] | null }[] {
  return [...template.matchAll(TOKEN)].map((m) => ({ name: m[1], forms: m[2] === undefined ? null : m[2].split("|") }));
}

/**
 * The text with its placeholders filled, or null when one of them has no value
 * (or its plural forms do not fit the language or the number). `display` = facts
 * the card writes in its own way. A value is put in as it is: braces, bars or
 * "$&" inside a name are not read again.
 */
export function fillText(template: string, facts: Facts, lang: Lang, kinds: Record<string, FactKind> = {}, display: Record<string, string> = {}): string | null {
  let ok = true;
  const out = template.replace(TOKEN, (_all, name: string, forms: string | undefined) => {
    const value = Object.hasOwn(facts, name) ? facts[name] : null;
    if (value === null || value === undefined || value === "" || typeof value === "boolean") {
      ok = false;
      return "";
    }
    if (forms !== undefined) {
      const f = forms.split("|");
      if (typeof value !== "number" || !Number.isInteger(value) || f.length !== (lang === "pl" ? 3 : 2)) {
        ok = false;
        return "";
      }
      return lang === "pl" ? plPlural(value, f[0], f[1], f[2]) : enPlural(value, f[0], f[1]);
    }
    if (typeof value === "string") return value;
    if (Object.hasOwn(display, name)) return display[name];
    if (kinds[name] === "year") return String(value);
    return Number.isInteger(value) ? fmtNum(value, lang) : fmtDec(value, lang);
  });
  return ok ? out : null;
}

function hash(s: string): number {
  // FNV-1a, 32 bits, then the murmur3 finalizer: texts that differ in their last letter must not sort alike
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** What makes this listener's result this one (spec ch. 10, step 3): year, top 3 artists, plays in the year. */
export function listenerSeed(data: WrappedDataset): string {
  const top3 = data.top_artists.slice(0, 3).map((a) => a.name.trim().toLowerCase());
  return [data.meta.year, ...top3, data.overview.valid_plays].join("|");
}

const sameText = (s: string) => s.trim().toLowerCase();
const NO_COPY: CopyChoice = Object.freeze({});
const POOLS: Record<Lang, readonly CopyVariant[]> = { pl: POOL_PL, en: POOL_EN };

/**
 * The pool texts of one result: one pass over `cards` (the shown cards, in story
 * order), so no text appears twice in it. The same dataset, language, tone and
 * cards always give the same result. A slot that is absent keeps the card's own text.
 */
export function chooseCopy(data: WrappedDataset, lang: Lang, tone: Tone, cards: readonly string[], pool: readonly CopyVariant[] = POOLS[lang]): CopyChoice {
  if (!Array.isArray(pool) || pool.length === 0) return NO_COPY;
  const choice: CopyChoice = {};
  try {
    const seed = listenerSeed(data);
    const used = new Set<string>();
    for (const card of cards) {
      const def = Object.hasOwn(CARD_COPY, card) ? CARD_COPY[card] : undefined;
      if (!def) continue;
      // a card or a slot that cannot be worked out keeps its own text; the rest of the result is still picked
      try {
        const ofCard = pool.filter((v) => v && v.card === card && (v.tone === "both" || v.tone === tone) && typeof v.text === "string");
        if (ofCard.length === 0) continue;
        const facts = cardFacts(card, data, lang);
        if (!facts) continue;
        const kinds = { ...COMMON_FACTS, ...def.facts };
        const display = CARD_DISPLAY[card]?.(data, lang) ?? {};
        for (const slot of Object.keys(def.slots)) {
          try {
            const eligible = ofCard
              .filter((v) => v.slot === slot && matches(v.when ?? {}, facts))
              .map((v) => ({ weight: Number.isFinite(v.weight) ? v.weight : 0, order: hash(`${seed}|${card}|${slot}|${v.text}`), text: fillText(v.text, facts, lang, kinds, display) }))
              .filter((v): v is { weight: number; order: number; text: string } => v.text !== null && v.text.trim() !== "")
              .sort((a, b) => b.weight - a.weight || a.order - b.order || (a.text < b.text ? -1 : a.text > b.text ? 1 : 0));
            const pick = eligible.find((v) => !used.has(sameText(v.text)));
            if (!pick) continue;
            used.add(sameText(pick.text));
            (choice[card] ??= {})[slot] = pick.text;
          } catch {
            continue;
          }
        }
      } catch {
        continue;
      }
    }
  } catch {
    return choice;
  }
  return choice;
}

const isRange = (c: object): c is { min?: number; max?: number } => !("in" in c);

/**
 * Everything wrong with a pool, one line per problem (empty = fine): unknown
 * card, slot, tone, fact or placeholder, a condition that does not fit the
 * fact's kind, plural forms that do not fit the language, text over the slot's length.
 */
export function validatePool(pool: readonly CopyVariant[], lang: Lang): string[] {
  const errors: string[] = [];
  pool.forEach((v, i) => {
    const at = `#${i} (${v.card}/${v.slot})`;
    const err = (msg: string) => errors.push(`${at}: ${msg}`);
    const def = Object.hasOwn(CARD_COPY, v.card) ? CARD_COPY[v.card] : undefined;
    if (!def) return err(`unknown card "${v.card}"`);
    if (!Object.hasOwn(def.slots, v.slot)) return err(`unknown slot "${v.slot}"`);
    if (v.tone !== "classic" && v.tone !== "roast" && v.tone !== "both") err(`unknown tone "${String(v.tone)}"`);
    if (typeof v.weight !== "number" || !Number.isFinite(v.weight)) err("weight is not a number");
    if (typeof v.text !== "string" || !v.text.trim()) return err("empty text");

    for (const [name, cond] of Object.entries(v.when ?? {})) {
      const kind = factKind(v.card, name);
      if (!kind) {
        err(`unknown fact "${name}" in when`);
        continue;
      }
      const list = typeof cond === "object" && cond !== null && "in" in cond ? cond.in : null;
      const numeric = kind === "number" || kind === "decimal" || kind === "year";
      const fits =
        kind === "text"
          ? false
          : kind === "flag"
            ? typeof cond === "boolean"
            : list
              ? Array.isArray(list) && list.length > 0 && list.every((x) => typeof x === (numeric ? "number" : "string"))
              : numeric
                ? typeof cond === "number" ||
                  (typeof cond === "object" && cond !== null && isRange(cond) && Object.keys(cond).length > 0 && Object.entries(cond).every(([k, x]) => (k === "min" || k === "max") && typeof x === "number"))
                : typeof cond === "string";
      if (!fits) err(kind === "text" ? `"${name}" is a text, it cannot be a condition` : `the condition on "${name}" does not fit a ${kind}`);
    }

    for (const t of tokens(v.text)) {
      const kind = factKind(v.card, t.name);
      if (!kind) err(`unknown placeholder "{${t.name}}"`);
      else if (kind === "flag" || kind === "word") err(`"{${t.name}}" is a ${kind}, it cannot be a placeholder`);
      else if (t.forms) {
        const want = lang === "pl" ? 3 : 2;
        if (kind === "decimal") err(`plural forms need a whole number, "{${t.name}}" can have a fraction`);
        else if (kind !== "number") err(`plural forms need a number, "{${t.name}}" is a ${kind}`);
        else if (t.forms.length !== want || t.forms.some((f) => !f.trim())) err(`"{${t.name}|…}" needs ${want} word forms in ${lang === "pl" ? "Polish" : "English"}`);
      }
    }
    const literal = v.text.replace(TOKEN, "");
    if (/[{}]/.test(literal)) err("a stray { or } in the text");
    if (literal.length > def.slots[v.slot]) err(`text longer than ${def.slots[v.slot]} characters`);
  });
  return errors;
}
