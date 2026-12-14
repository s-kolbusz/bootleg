/**
 * The card pool (spec etap 3, ch. 4): which middle cards a listener gets.
 *
 * Evaluated from the dataset each time the player needs it (no stored
 * `card_pool`), so saved results, the demo and gallery fixtures work as they are.
 * The 10 current cards use only dataset fields that existed before the pool; the
 * new cards read their own optional fields and have no data without them.
 */
import { historyYears } from "../../cards/cardData";
import type { WrappedDataset } from "../../types/wrapped";
import { SLIDE_TITLES } from "../i18n";
import { dropInterest, riseInterest } from "./history";
import { T } from "./thresholds";

/** Fixed story order (U3), ids from SLIDE_TITLES. */
export const STORY_ORDER: readonly string[] = SLIDE_TITLES.map((s) => s.id);
export const FIRST_CARD = "intro";
export const LAST_CARD = "summary";
export const MIDDLE_CARDS: readonly string[] = STORY_ORDER.filter((id) => id !== FIRST_CARD && id !== LAST_CARD);
/** Spec ch. 3: interest is exactly 1 whenever they have data. */
export const CORE_CARDS = ["minutes", "top-artist", "top-artists", "top-tracks"] as const;
/** New cards (spec ch. 11, tasks 2 and 3): their data comes from the whole history, which older datasets lack. */
export const NEW_CARDS = ["first-track", "long-forms", "top-guest", "year-long-track", "searched", "loop-of-year", "comebacks", "rise", "drop", "most-loyal"] as const;
/** Reason of a new card on a dataset built before it (old saved result, demo, gallery fixture). */
export const NEEDS_FILE = "new.needsFile";

/** True when the dataset was built before the new cards existed, so they cannot be shown. */
export function lacksNewCardData(d: WrappedDataset): boolean {
  return (
    d.most_loyal === undefined ||
    d.loop_of_year === undefined ||
    d.comebacks === undefined ||
    d.rise === undefined ||
    d.drop === undefined ||
    // batch 2: a result saved between the two batches has the fields above but not these
    d.first_track === undefined ||
    d.top_guest === undefined ||
    d.year_long_track === undefined ||
    d.long_forms === undefined ||
    d.searched === undefined
  );
}

export interface PoolEntry {
  id: string;
  hasData: boolean;
  /** 1 = exactly the threshold. 0 when there is no data. */
  interest: number;
  /** Reason key (`<id>.none`, `<id>.low`, …) when the card is below the threshold or has no data; null otherwise. */
  reason: string | null;
}

export interface CardOverrides {
  include: string[];
  exclude: string[];
}

export const NO_OVERRIDES: CardOverrides = { include: [], exclude: [] };

interface Judged {
  hasData: boolean;
  interest: number;
  /** Reason when below the threshold; defaults to `<id>.low`. */
  low?: string;
  /** Reason when there is no data; defaults to `<id>.none`. */
  none?: string;
}

/** Rise and drop: both years have data in enough months (a partial year is not a breakup). */
const fullYears = (s: { months?: { prev: number; now: number } }) =>
  (s.months?.prev ?? 0) >= T.yearShift.minMonths && (s.months?.now ?? 0) >= T.yearShift.minMonths;

/** A new card on a dataset without its field. */
const NO_FIELD: Judged = { hasData: false, interest: 0, none: NEEDS_FILE };

const ratio = (value: number, threshold: number) => Math.max(0, value) / threshold;

const RULES: Record<string, (d: WrappedDataset) => Judged> = {
  minutes: (d) => ({ hasData: d.overview.listened_minutes > 0, interest: 1 }),
  microgenres: (d) => ({ hasData: d.overview.tagged_plays_pct > 0, interest: ratio(d.overview.tagged_plays_pct, T.microgenres.coveragePct) }),
  cities: (d) => ({ hasData: d.chronobiology.city_mapped_pct > 0, interest: ratio(d.chronobiology.city_mapped_pct, T.cities.coveragePct) }),
  eras: (d) => ({
    hasData: d.eras.filter((e) => e.plays > 0).length >= T.eras.minSeasons,
    interest: ratio(d.overview.dated_tracks_count, T.eras.datedTracks),
  }),
  "top-artist": (d) => ({ hasData: d.top_artists.length >= T.core.topArtistMin, interest: 1 }),
  "top-artists": (d) => ({ hasData: d.top_artists.length >= T.core.topArtistsMin, interest: 1 }),
  "top-tracks": (d) => ({ hasData: d.top_tracks.length >= T.core.topTracksMin, interest: 1 }),
  obsessions: (d) => {
    const o = d.obsessions;
    const top = o.longest_sessions?.[0];
    // the same hours the card shows (Slide09)
    const hours = top ? top.hours : o.peak_day.hours || Math.round(o.peak_day.minutes / 60);
    return {
      // the card's second line needs either runner-up sessions or a dated peak day (Slide09)
      hasData:
        Boolean(o.peak_day.date && o.peak_day.plays > 0 ? true : (o.longest_sessions?.length ?? 0) >= 2) &&
        d.overview.longest_streak_days > 0,
      interest: ratio(hours, T.obsessions.sessionHours),
    };
  },
  personality: (d) => {
    const p = d.listening_personality;
    const f = d.flags;
    return {
      hasData: Boolean(p?.pl?.title && p?.en?.title && f?.red_flag_pl && f?.green_flag_pl && f?.red_flag_en && f?.green_flag_en),
      interest: ratio(d.overview.valid_plays, T.personality.validPlays),
    };
  },
  discoveries: (d) => {
    const hasData = d.breakthrough_artists.length > 0;
    if (historyYears(d).length <= 1) return { hasData, interest: T.discoveries.firstYearInterest, low: "discoveries.firstYear" };
    return { hasData, interest: ratio(d.breakthrough_artists.length, T.discoveries.breakthroughs) };
  },
  "first-track": (d) => {
    if (d.first_track === undefined) return NO_FIELD;
    const f = d.first_track;
    if (!f) return { hasData: false, interest: 0 };
    // spec ch. 5: either is enough. Above the threshold: plays / 5, or 1 + 1/20 for every place above #20.
    const top = T.firstTrack.artistTopRank;
    const byRank = f.artist_rank !== null && f.artist_rank >= 1 && f.artist_rank <= top ? 1 + (top - f.artist_rank) / top : 0;
    return { hasData: true, interest: Math.max(ratio(f.later_plays, T.firstTrack.laterPlays), byRank) };
  },
  "long-forms": (d) => {
    if (d.long_forms === undefined) return NO_FIELD;
    return { hasData: d.long_forms.count >= T.longForms.minEvents, interest: ratio(d.long_forms.count, T.longForms.events) };
  },
  "top-guest": (d) => {
    if (d.top_guest === undefined) return NO_FIELD;
    const top = d.top_guest.guests[0];
    return { hasData: d.top_guest.guest_plays >= T.topGuest.minGuestPlays && Boolean(top), interest: top ? ratio(top.plays, T.topGuest.guestPlays) : 0 };
  },
  "year-long-track": (d) => {
    if (d.year_long_track === undefined) return NO_FIELD;
    const y = d.year_long_track;
    if (!y || y.months_in_year < T.yearLongTrack.minMonthsInYear || y.months < T.yearLongTrack.minMonths) return { hasData: false, interest: 0 };
    return { hasData: true, interest: ratio(y.months, T.yearLongTrack.months) };
  },
  searched: (d) => {
    if (d.searched === undefined) return NO_FIELD;
    return { hasData: d.searched.count >= T.searched.minSearches, interest: ratio(d.searched.count, T.searched.searches) };
  },
  "loop-of-year": (d) => {
    if (d.loop_of_year === undefined) return NO_FIELD;
    const l = d.loop_of_year;
    return { hasData: l !== null, interest: l ? ratio(l.extra_plays, T.loopOfYear.extraRepeats) : 0 };
  },
  comebacks: (d) => {
    if (d.comebacks === undefined) return NO_FIELD;
    // the card leads with the longest break; interest is the most returns of one artist on it (spec ch. 5)
    const most = Math.max(0, ...d.comebacks.map((a) => a.returns));
    return { hasData: d.comebacks.length > 0, interest: ratio(most, T.comebacks.returns) };
  },
  rise: (d) => {
    if (d.rise === undefined) return NO_FIELD;
    const top = d.rise.artists[0];
    if (!d.rise.previous_year) return { hasData: false, interest: 0, none: "rise.noPrevYear" };
    if (!fullYears(d.rise)) return { hasData: false, interest: 0, none: "rise.partial" };
    return { hasData: Boolean(top), interest: top ? riseInterest(top) : 0 };
  },
  drop: (d) => {
    if (d.drop === undefined) return NO_FIELD;
    const top = d.drop.artists[0];
    if (!d.drop.previous_year) return { hasData: false, interest: 0, none: "drop.noPrevYear" };
    if (!fullYears(d.drop)) return { hasData: false, interest: 0, none: "drop.partial" };
    return { hasData: Boolean(top), interest: top ? dropInterest(top) : 0 };
  },
  "most-loyal": (d) => {
    if (d.most_loyal === undefined) return NO_FIELD;
    const top = d.most_loyal.artists[0];
    return {
      hasData: d.most_loyal.months_with_data >= T.mostLoyal.minMonthsWithData && Boolean(top),
      interest: top ? ratio(top.months, T.mostLoyal.topMonths) : 0,
    };
  },
};

/** hasData, interest and reason for every middle card, in story order. */
export function evaluatePool(data: WrappedDataset): PoolEntry[] {
  return MIDDLE_CARDS.map((id) => {
    let j: Judged;
    try {
      j = RULES[id](data);
    } catch {
      // an old or partial dataset missing a field: treat as no data rather than break the player
      j = { hasData: false, interest: 0 };
    }
    if (!j.hasData) return { id, hasData: false, interest: 0, reason: j.none ?? `${id}.none` };
    const interest = Math.round(j.interest * 1000) / 1000;
    return { id, hasData: true, interest, reason: interest >= 1 ? null : j.low ?? `${id}.low` };
  });
}

/** Steps 1–2: cards at or above the threshold, topped up to the minimum by interest. */
export function autoChosen(pool: PoolEntry[]): Set<string> {
  const chosen = new Set(pool.filter((e) => e.hasData && e.interest >= 1).map((e) => e.id));
  if (chosen.size < T.minMiddleCards) {
    const order = new Map(MIDDLE_CARDS.map((id, i) => [id, i]));
    const extra = pool
      .filter((e) => e.hasData && !chosen.has(e.id))
      // ties keep story order, so the result is stable
      .sort((a, b) => b.interest - a.interest || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    for (const e of extra) {
      if (chosen.size >= T.minMiddleCards) break;
      chosen.add(e.id);
    }
  }
  return chosen;
}

/** Steps 3–5: the listener's changes on top, then story order with intro and summary around it. */
export function selectCards(pool: PoolEntry[], overrides: CardOverrides = NO_OVERRIDES): string[] {
  const chosen = autoChosen(pool);
  const withData = new Set(pool.filter((e) => e.hasData).map((e) => e.id));
  for (const id of overrides.include) if (withData.has(id)) chosen.add(id);
  for (const id of overrides.exclude) chosen.delete(id);
  return [FIRST_CARD, ...MIDDLE_CARDS.filter((id) => chosen.has(id)), LAST_CARD];
}

/** Switch a card on or off, keeping only what differs from the automatic choice. */
export function setCardOn(overrides: CardOverrides, id: string, on: boolean, autoOn: boolean): CardOverrides {
  const include = overrides.include.filter((x) => x !== id);
  const exclude = overrides.exclude.filter((x) => x !== id);
  if (on && !autoOn) include.push(id);
  if (!on && autoOn) exclude.push(id);
  return { include, exclude };
}
