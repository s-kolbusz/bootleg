/**
 * Small data helpers shared by the cards, so every card derives years, date
 * ranges and "is there enough data" decisions the same way, from the user's
 * own dataset instead of the owner's.
 */
import { fmtDateShort } from "../lib/i18n";
import type { Lang, WrappedDataset } from "../types/wrapped";

/** English singular/plural. */
export const enPlural = (n: number, one: string, many: string) => (Math.abs(n) === 1 ? one : many);

/** Years of history (from multi_year), oldest first; always contains the summarized year. */
export function historyYears(data: WrappedDataset): number[] {
  const years = data.multi_year.filter((y) => y.hours >= 1 || y.valid_plays >= 50).map((y) => y.year);
  if (!years.includes(data.meta.year)) years.push(data.meta.year);
  return [...new Set(years)].sort((a, b) => a - b);
}

/** "2022 - 2026", or just "2026" for one year. */
export function historyRange(data: WrappedDataset): string {
  const ys = historyYears(data);
  return ys.length > 1 ? `${ys[0]} - ${ys[ys.length - 1]}` : String(ys[0]);
}

/** True when the dataset has the previous year to compare with. */
export function hasPreviousYear(data: WrappedDataset): boolean {
  return data.multi_year.some((y) => y.year === data.meta.year - 1 && y.hours > 0);
}

function dayNumber(isoDay: string): number {
  const [y, m, d] = isoDay.slice(0, 10).split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

/**
 * Share of days with listening, over the days the export actually covers.
 * If the data starts after January (first year on YouTube Music, or a partial
 * export), the share is counted from the first day with data, not from 1 Jan.
 */
export function activeDayShare(data: WrappedDataset): { pct: number; since: string | null; until: string | null } {
  const [first, last] = data.meta.date_range;
  const year = data.meta.year;
  if (!first || !last) return { pct: data.overview.active_days_pct_ytd, since: null, until: null };
  const startsLate = first.slice(0, 7) > `${year}-01`;
  const endsEarly = last.slice(0, 10) < `${year}-12-31`;
  if (!startsLate) {
    return { pct: data.overview.active_days_pct_ytd, since: null, until: endsEarly ? last.slice(0, 10) : null };
  }
  const span = dayNumber(last) - dayNumber(first) + 1;
  const pct = Math.min(100, Math.round((100 * data.overview.active_days) / Math.max(1, span)));
  return { pct, since: first.slice(0, 10), until: null };
}

/** Label for activeDayShare in the given language. */
export function activeDayShareLabel(data: WrappedDataset, lang: Lang): string {
  const { pct, since, until } = activeDayShare(data);
  if (since) {
    return lang === "pl"
      ? `${pct}% dni od ${fmtDateShort(since, lang)}`
      : `${pct}% of days since ${fmtDateShort(since, lang)}`;
  }
  if (lang === "pl") return `${pct}% dni w roku`;
  return until ? `${pct}% of year to ${fmtDateShort(until, lang)}` : `${pct}% of the year`;
}

/** Initials for monogram placeholders ("The Paper Lanterns" -> "PL"). */
export function initialsOf(name: string): string {
  const words = (name || "?")
    .replace(/^the\s+/i, "")
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w));
  return (
    words
      .slice(0, 2)
      .map((w) => (w.match(/[\p{L}\p{N}]/u)?.[0] || "").toUpperCase())
      .join("") || "?"
  );
}

/**
 * One rule for "nothing much happens at night" (23:00-05:00), shared by the
 * night-shift kicker and the sentence under it: a small share of the plays, or
 * too few plays to name anyone.
 */
export function hasQuietNights(data: WrappedDataset): boolean {
  const night = data.chronobiology.late_night;
  return night.share_pct < 5 || night.plays < 10;
}

/** True when the artist was already played before the summarized year. */
export function isReturningArtist(artist: { plays: number; alltime_plays: number; years_active: number[]; prior_plays?: number }, year: number): boolean {
  return (artist.prior_plays ?? 0) > 0 || artist.alltime_plays > artist.plays || (artist.years_active || []).some((y) => y < year);
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The loop of the year is the track card 09 already shows as its one-day loop
 * (spec etap 3, ch. 9): then the new card talks about the days with a loop.
 */
export function loopMatchesCard09(data: WrappedDataset): boolean {
  const l = data.loop_of_year;
  if (!l) return false;
  const o = data.obsessions;
  const shown = [o.detected_loops?.[0], o.longest_loop].filter(Boolean) as { artist: string; title: string }[];
  return shown.some((x) => sameName(x.artist, l.artist) && sameName(x.title, l.title));
}

/** The most loyal artist is also card 11's first veteran (spec U5). */
export function loyalMatchesCard11(data: WrappedDataset): boolean {
  const top = data.most_loyal?.artists[0];
  const vet = data.veteran_artists[0];
  return Boolean(top && vet && sameName(top.name, vet.name));
}

/** The track that lasted the year is also card 08's #1 (spec etap 3, ch. 9): the card still shows and its text nods to it. */
export function yearLongMatchesCard08(data: WrappedDataset): boolean {
  const y = data.year_long_track;
  const top = data.top_tracks[0];
  return Boolean(y && top && sameName(y.title, top.title) && sameName(y.artist, top.artist));
}
