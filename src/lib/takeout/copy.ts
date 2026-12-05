/**
 * Copy the engine writes into a dataset (flags, season titles), kept apart from
 * the number crunching so the same functions can refresh a stored or bundled
 * dataset at load time (see refreshDatasetCopy): a dataset saved months ago, or
 * the bundled demo, never shows text from an older version of the copy.
 */
import type { EraRecord, WrappedDataset } from "../../types/wrapped";
import { plPlural } from "../i18n";
import { ARCHETYPE_COPY } from "./archetype";

const fmtPl = (n: number) => n.toLocaleString("pl-PL").replace(/\s/g, " ");
const fmtEn = (n: number) => n.toLocaleString("en-US");
const decPl = (n: number) => String(n).replace(".", ",");

type MostSkipped = WrappedDataset["skip_insights"]["most_skipped"][number];
type NoSkipIcon = WrappedDataset["skip_insights"]["no_skip_icons"][number];

export interface FlagInputs {
  mostSkipped?: MostSkipped | null;
  noSkipTop?: NoSkipIcon | null;
  onePlayArtists: number;
  ghostingPct: number;
  top10SharePct: number;
  uniqueArtists: number;
  completionRatePct: number;
}

/** A "most skipped artist" is only a flag with enough attempts and a real skip habit. */
export const SKIP_FLAG_MIN_STARTS = 20;
export const SKIP_FLAG_MIN_SKIPS = 5;
export const SKIP_FLAG_MIN_RATE_PCT = 20;
/** One-play artists are only a flag when they are a visible part of the roster. */
export const GHOST_FLAG_MIN_ARTISTS = 5;
export const GHOST_FLAG_MIN_PCT = 10;

/** With this few artists "the top 10 took N%" is a tautology, not a flag. */
export function isTinyCircle(uniqueArtists: number, top10SharePct: number): boolean {
  return uniqueArtists <= 10 || top10SharePct >= 95;
}

/** Plays spread so thin that the top 10 barely matter: "nobody gets loyalty" is the joke, not "closed doors". */
export function isScattered(uniqueArtists: number, top10SharePct: number): boolean {
  return uniqueArtists > 50 && top10SharePct < 30;
}

export function buildFlags(i: FlagInputs): WrappedDataset["flags"] {
  const ms = i.mostSkipped;
  const skipFlag =
    ms && ms.raw_starts >= SKIP_FLAG_MIN_STARTS && ms.skips >= SKIP_FLAG_MIN_SKIPS && ms.skip_rate_pct >= SKIP_FLAG_MIN_RATE_PCT ? ms : null;
  const ghosted = i.onePlayArtists >= GHOST_FLAG_MIN_ARTISTS && i.ghostingPct >= GHOST_FLAG_MIN_PCT;
  const topN = Math.min(10, i.uniqueArtists);
  const onePlayPl = `${fmtPl(i.onePlayArtists)} ${plPlural(i.onePlayArtists, "wykonawcy", "wykonawców", "wykonawców")}`;

  // Each half of the red flag only when its number is there (no "And 0 artists?").
  let red_flag_pl: string;
  let red_flag_en: string;
  if (skipFlag) {
    red_flag_pl =
      `Najczęściej wciskano „dalej” przy ${skipFlag.name}: ${Math.round(skipFlag.skip_rate_pct)}% prób (${skipFlag.skips}/${skipFlag.raw_starts}).` +
      (ghosted ? ` Jedna randka dla ${onePlayPl}, potem następny.` : "");
    red_flag_en =
      `You skipped ${skipFlag.name} ${Math.round(skipFlag.skip_rate_pct)}% of the time (${skipFlag.skips}/${skipFlag.raw_starts}).` +
      (ghosted ? ` And ${fmtEn(i.onePlayArtists)} artists? One play, zero callbacks.` : "");
  } else if (ghosted) {
    red_flag_pl = `Jedna randka dla ${onePlayPl} (${i.ghostingPct}% wszystkich). Bez dogrywek.`;
    red_flag_en = `Played ${fmtEn(i.onePlayArtists)} artists once (${i.ghostingPct}% of all artists). Zero second dates.`;
  } else if (isTinyCircle(i.uniqueArtists, i.top10SharePct)) {
    red_flag_pl = `${i.uniqueArtists} ${plPlural(i.uniqueArtists, "wykonawca", "wykonawców", "wykonawców")} przez cały rok. Lista gości zamknięta.`;
    red_flag_en = `Your whole year fit on ${i.uniqueArtists} ${i.uniqueArtists === 1 ? "artist" : "artists"}. The guest list is closed.`;
  } else if (isScattered(i.uniqueArtists, i.top10SharePct)) {
    red_flag_pl = `${fmtPl(i.uniqueArtists)} wykonawców, a top 10 zgarnęło tylko ${decPl(i.top10SharePct)}% odsłuchów. Każdy dostaje swoją szansę, nikt nie dostaje pierścionka.`;
    red_flag_en = `${fmtEn(i.uniqueArtists)} artists, and your top 10 got only ${i.top10SharePct}% of plays. Everyone gets a turn, nobody gets a ring.`;
  } else {
    red_flag_pl = `Top ${topN} zgarnęło ${decPl(i.top10SharePct)}% odsłuchów. Nowe brzmienia proszą o numerek.`;
    red_flag_en = `Your top ${topN} took ${i.top10SharePct}% of your plays. New artists need an appointment.`;
  }

  const ns = i.noSkipTop;
  const comp = i.completionRatePct;
  let green_flag_pl: string;
  let green_flag_en: string;
  if (ns && ns.skips === 0) {
    green_flag_pl = `${decPl(comp)}% utworów gra ponad 30 s bez „dalej”. Przy ${ns.name}: ani jednego skoku do następnego (${ns.valid_plays}/${ns.raw_starts}).`;
    green_flag_en = `${comp}% of tracks clear 30 seconds. ${ns.name}: zero skips (${ns.valid_plays}/${ns.raw_starts}).`;
  } else if (ns) {
    green_flag_pl = `${decPl(comp)}% utworów gra ponad 30 s bez „dalej”. Przy ${ns.name} finał wygrywa w ${decPl(ns.completion_pct)}% prób.`;
    green_flag_en = `${comp}% of tracks clear 30 seconds. ${ns.name} gets played through ${ns.completion_pct}% of the time.`;
  } else {
    green_flag_pl = `${decPl(comp)}% utworów dostaje ponad 30 s na własny występ.`;
    green_flag_en = `${comp}% of tracks clear 30 seconds.`;
  }
  return { red_flag_pl, red_flag_en, green_flag_pl, green_flag_en };
}

export type SeasonIntensity = "peak" | "middle" | "quiet";

/**
 * How each season ranks against the average season with listening: a title
 * like "Peak Rotation" has to be earned, and the quietest season says so.
 * A single season with data has nothing to rank against and stays "middle".
 */
export function seasonIntensities(plays: number[]): SeasonIntensity[] {
  const active = plays.filter((p) => p > 0);
  const mean = active.reduce((s, p) => s + p, 0) / Math.max(1, active.length);
  return plays.map((p) => {
    if (p <= 0) return "quiet";
    if (active.length < 2) return "middle";
    if (p >= mean * 1.15) return "peak";
    if (p <= mean * 0.85) return "quiet";
    return "middle";
  });
}

export const SEASONS: { id: string; m: number[]; mpl: string; men: string }[] = [
  { id: "era_1", m: [1, 2, 3, 4], mpl: "Sty–Kwi", men: "Jan - Apr" },
  { id: "era_2", m: [5, 6, 7, 8], mpl: "Maj–Sie", men: "May - Aug" },
  { id: "era_3", m: [9, 10, 11, 12], mpl: "Wrz–Gru", men: "Sep - Dec" },
];

const SEASON_TITLES: Record<string, Record<SeasonIntensity, { pl: string; en: string }>> = {
  era_1: {
    peak: {
      pl: "Pełny rozbieg · Głośno od stycznia",
      en: "Winter Overdrive · Loud From Day One",
    },
    middle: { pl: "Rozruch z przytupem · Własne tempo", en: "Winter Warm-Up · Cold Mornings" },
    quiet: {
      pl: "Powolny rozbieg · Muzyka nabiera tempa",
      en: "Winter Hibernation · Slow Start",
    },
  },
  era_2: {
    peak: { pl: "Sezon na dokładkę · Pełna moc", en: "Summer Overdrive · Peak Rotation" },
    middle: {
      pl: "Wakacyjny dryf · Własne tempo",
      en: "Summer Cruise · Steady Rotation",
    },
    quiet: {
      pl: "Wakacyjna sjesta · Muzyka na urlopie",
      en: "Summer Siesta · Out of Office",
    },
  },
  era_3: {
    peak: {
      pl: "Finał na pełnej · Mocne wejście na metę",
      en: "Autumn Overdrive · Strong Finish",
    },
    middle: { pl: "Finał bez napisów · Jeszcze jeden numer", en: "Autumn Night Mode · Final Lap" },
    quiet: {
      pl: "Rok zwalnia · Bateria na rezerwie",
      en: "Autumn Wind-Down · Low Battery",
    },
  },
};

/** Season title by id and rank; an unknown id gets its month range (neutral), never stale text. */
export function seasonTitle(era: Pick<EraRecord, "id" | "months_pl" | "months_en">, intensity: SeasonIntensity): { pl: string; en: string } {
  return SEASON_TITLES[era.id]?.[intensity] ?? { pl: era.months_pl, en: era.months_en };
}

/**
 * Replace every piece of engine-written copy in a dataset (archetype name and
 * tagline, flags, season titles) with the current copy, recomputed from the
 * numbers stored in the dataset. Nothing stored as text survives: where a
 * number is missing the functions above fall back to their generic branch.
 */
export function refreshDatasetCopy<T extends WrappedDataset>(ds: T): T {
  const out: T = { ...ds };

  const lp = ds.listening_personality;
  const arch = lp?.archetype_id ? ARCHETYPE_COPY[lp.archetype_id] : undefined;
  if (lp && arch) out.listening_personality = { ...lp, pl: arch.pl, en: arch.en };

  if (ds.overview) {
    out.flags = buildFlags({
      mostSkipped: ds.skip_insights?.most_skipped?.[0],
      noSkipTop: ds.skip_insights?.no_skip_icons?.[0],
      onePlayArtists: ds.overview.one_play_artists ?? 0,
      ghostingPct: ds.competitive?.ghosting_pct ?? 0,
      top10SharePct: ds.overview.top10_artists_share_pct ?? 0,
      uniqueArtists: ds.overview.unique_artists ?? 0,
      completionRatePct: ds.overview.completion_rate_pct ?? 0,
    });
  }

  if (Array.isArray(ds.eras)) {
    const ranks = seasonIntensities(ds.eras.map((e) => e.plays));
    out.eras = ds.eras.map((e, idx) => {
      const t = seasonTitle(e, ranks[idx]);
      return { ...e, title_pl: t.pl, title_en: t.en };
    });
  }
  return out;
}
