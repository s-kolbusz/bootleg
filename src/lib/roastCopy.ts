import { fmtDec, fmtNum, plPlural } from "./i18n";
import type { ArtistRecord, Lang, SoundCityRecord, WrappedDataset } from "../types/wrapped";

/**
 * "Roast" tone copy. Every claim is conditioned on the user's own numbers, so a
 * light listener is not told they never take their headphones off.
 * New Polish lines are English placeholders marked TODO-PL (copy pass pending).
 */

export function getIntroRoast(data: WrappedDataset, lang: Lang): string {
  const days = data.overview.active_days;
  const avg = data.overview.avg_hours_per_active_day;
  const avgH = fmtDec(avg, lang);
  if (avg < 1) {
    return lang === "pl"
      ? /* TODO-PL */ `${days} ${days === 1 ? "day" : "days"} at ${avgH}h a day. Your headphones mostly worked part-time.`
      : `${days} ${days === 1 ? "day" : "days"} at ${avgH}h a day. Your headphones mostly worked part-time.`;
  }
  if (lang === "pl") {
    return days >= 250
      ? `${days} dni w roku i ${avgH} godz. dziennie. Słuchawki błagały o litość, a głośność i tak szła w górę.`
      : `${days} ${plPlural(days, "dzień", "dni", "dni")} i ${avgH} godz. dziennie ze słuchawkami. Ktoś tu wyraźnie unika własnych myśli.`;
  }
  return days >= 250
    ? `${days} active days at ${avgH}h a day. Your headphones filed for overtime.`
    : `${days} days and ${avgH}h a day plugged in. Avoiding silence was a full-time sport.`;
}

export function getMinutesRoastBadge(data: WrappedDataset, lang: Lang): string {
  const days = Math.round(data.overview.nonstop_days);
  if (days < 2) {
    const hours = Math.round(data.overview.listened_hours);
    return lang === "pl"
      ? /* TODO-PL */ `${hours} ${hours === 1 ? "HOUR" : "HOURS"} IN TOTAL · STILL WARMING UP`
      : `${hours} ${hours === 1 ? "HOUR" : "HOURS"} IN TOTAL · STILL WARMING UP`;
  }
  if (lang === "pl") {
    return `${days} ${plPlural(days, "DOBA", "DOBY", "DÓB")} NON STOP · KIEDY TY ŻYJESZ?`;
  }
  return `${days} NONSTOP DAYS · TOUCH GRASS SOON`;
}

export function getMicrogenresRoastSub(data: WrappedDataset, lang: Lang): string {
  const ghost = data.competitive.ghosting_pct;
  if (ghost < 15) {
    return lang === "pl"
      ? /* TODO-PL */ `Only ${ghost}% one-play artists. You know what you like and you are not taking questions.`
      : `Only ${ghost}% one-play artists. You know what you like and you are not taking questions.`;
  }
  if (lang === "pl") {
    return `${ghost}% wykonawców na jedną randkę. Twój algorytm potrzebuje psychoterapii.`;
  }
  return `${ghost}% one-play artists. Even your algorithm gave up predicting you.`;
}

/**
 * Cities headline + night-shift kicker. The headline only says what the data
 * says (which scene is biggest), not when it was played. `nightSharePct` is the
 * 23:00-05:00 share of plays; the "sleep is cancelled" joke needs real nights.
 */
export function getCitiesRoast(
  topCities: SoundCityRecord[],
  lang: Lang,
  year?: number,
  nightSharePct = 100
): { headline: string; nightKicker: string } {
  const quietNights = nightSharePct < 5;
  if (lang === "pl") {
    const headline =
      topCities.length >= 2
        ? /* TODO-PL */ `Passport stamped in ${topCities[0].name_pl}, weekend trips to ${topCities[1].name_pl}`
        : topCities.length === 1
          ? /* TODO-PL */ `All roads lead to ${topCities[0].name_pl}`
          : `Twoja mapa ucieczek${year ? ` ${year}` : ""}`;
    return {
      headline,
      nightKicker: quietNights
        ? /* TODO-PL */ "NIGHT SHIFT (11 PM - 5 AM) · YOU ACTUALLY SLEEP"
        : "NOCNA ZMIANA (23:00 - 05:00) · SEN JEST DLA SŁABYCH",
    };
  }
  const headline =
    topCities.length >= 2
      ? `Passport stamped in ${topCities[0].name_en}, weekend trips to ${topCities[1].name_en}`
      : topCities.length === 1
        ? `All roads lead to ${topCities[0].name_en}`
        : year
          ? `Your ${year} sound escapes`
          : "Your sound escapes";
  return {
    headline,
    nightKicker: quietNights ? "NIGHT SHIFT (11 PM - 5 AM) · YOU ACTUALLY SLEEP" : "NIGHT SHIFT (11 PM - 5 AM) · SLEEP IS CANCELLED",
  };
}

/** `eras` = number of seasons with any listening (1-3). */
export function getErasRoastHeadline(lang: Lang, eras = 3): string {
  if (eras >= 3) return lang === "pl" ? "Trzy fazy jednej obsesji" : "Three phases of one obsession";
  if (eras === 2) return lang === "pl" ? /* TODO-PL */ "Two phases of one obsession" : "Two phases of one obsession";
  return lang === "pl" ? /* TODO-PL */ "One season, one obsession" : "One season, one obsession";
}

export function getTopArtistRoastCaption(artist: ArtistRecord, lang: Lang, validPlays?: number): string {
  const hours = fmtDec(artist.hours, lang);
  const share = validPlays ? (100 * artist.plays) / Math.max(1, validPlays) : 100;
  if (share < 8) {
    return lang === "pl"
      ? /* TODO-PL */ `${fmtNum(artist.plays, lang)} plays across ${artist.active_days} days (${hours}h). On top, but the rest of the queue put up a fight.`
      : `${fmtNum(artist.plays, lang)} plays across ${artist.active_days} days (${hours}h). On top, but the rest of the queue put up a fight.`;
  }
  if (lang === "pl") {
    return `${fmtNum(artist.plays, lang)} ${plPlural(artist.plays, "odsłuch", "odsłuchy", "odsłuchów")} w ${artist.active_days} ${plPlural(artist.active_days, "dzień", "dni", "dni")} (${hours} godz.). Reszta playlisty nawet nie dostała głosu.`;
  }
  return `${fmtNum(artist.plays, lang)} ${artist.plays === 1 ? "play" : "plays"} across ${artist.active_days} ${artist.active_days === 1 ? "day" : "days"} (${hours}h). Everybody else in your queue was just filler.`;
}

/** `count` = how many artists the list actually shows (1-5). */
export function getTopArtistsRoast(
  lang: Lang,
  count = 5
): {
  eyebrow: string;
  headline: string;
  roles: string[];
} {
  if (lang === "pl") {
    return {
      eyebrow: "LUDZIE, KTÓRZY ZJEDLI TWÓJ CZAS",
      headline: count >= 5 ? "Piątka z zakazem opuszczania kolejki" : /* TODO-PL */ `${count} names locked in your queue`,
      roles: [
        "Głośnik w dzierżawie na stałe",
        "Jazda na gapę bez końca",
        "Nocna zmiana w słuchawkach",
        "Zawsze poza kolejką",
        "Na doczepkę, ale zostaje",
      ],
    };
  }
  return {
    eyebrow: "THE ONES WHO ATE YOUR BATTERY",
    headline: count >= 5 ? "Five names locked in your queue" : `${count} ${count === 1 ? "name" : "names"} locked in your queue`,
    roles: [
      "Full Lease on Your Speakers",
      "Permanent Free Rider",
      "Late-Night Headphone Roommate",
      "Always Cuts the Queue",
      "Refuses to Leave",
    ],
  };
}

export function getTopTracksRoastHeadline(lang: Lang, count = 5): string {
  if (count < 5) {
    return lang === "pl"
      ? /* TODO-PL */ `${count} ${count === 1 ? "track" : "tracks"} you refused to let rest`
      : `${count} ${count === 1 ? "track" : "tracks"} you refused to let rest`;
  }
  return lang === "pl" ? "Pięć numerów, które zajechały głośnik" : "Five tracks you refused to let rest";
}

/** `sessionHours` = the longest session; the "no silence" joke needs a real marathon. */
export function getObsessionsRoast(
  dateStr: string,
  lang: Lang,
  sessionHours = 24
): { eyebrow: string; headline: string; marathonSub: string } {
  const short = sessionHours < 2;
  if (lang === "pl") {
    return {
      eyebrow: "DIAGNOZA: BRAK PRZYCISKU PAUZY",
      headline: short ? /* TODO-PL */ `${dateStr}: your longest stretch` : `${dateStr}: dzień bez ciszy (dosłownie)`,
      marathonSub: short ? /* TODO-PL */ "without a single break" : "ciągłego grania bez litości dla uszu",
    };
  }
  return {
    eyebrow: "DIAGNOSIS: NO PAUSE BUTTON FOUND",
    headline: short ? `${dateStr}: your longest stretch` : `${dateStr}: allergic to silence`,
    marathonSub: short ? "without a single break" : "nonstop listening until the battery quit",
  };
}

export function getPersonalityRoast(
  data: WrappedDataset,
  lang: Lang
): { tagline: string; redFlag: string; greenFlag: string } {
  const topArtist = data.top_artists[0]?.name || "Top #1";
  const topTrack = data.top_tracks[0]?.title || "#1";
  const onePlayN = data.overview.one_play_artists;
  const brutalN = data.overview.brutal_skips_5s;
  const onePlay = fmtNum(onePlayN, lang);
  const brutal = fmtNum(brutalN, lang);
  const comp = fmtDec(data.overview.completion_rate_pct, lang);
  const top10 = fmtDec(data.overview.top10_artists_share_pct, lang);
  const topN = Math.min(10, data.overview.unique_artists);

  // Tagline: the "skip then run back" joke needs actual quick skips.
  const fewSkips = brutalN < 10;
  // Red flag: needs ghosted artists and quick skips; otherwise roast the loyalty.
  const ghostAndSkip = onePlayN >= 5 && brutalN >= 10;

  if (lang === "pl") {
    return {
      tagline: fewSkips
        ? /* TODO-PL */ `You almost never skip. ${topArtist} gets your full, undivided attention.`
        : `Odrzucasz ${brutal} ${plPlural(brutalN, "numer", "numery", "numerów")} w pierwszych 5 sekundach, a potem i tak wracasz do ${topArtist}.`,
      redFlag: ghostAndSkip
        ? `${onePlay} ${plPlural(onePlayN, "artysta wyrzucony", "artystów wyrzuconych", "artystów wyrzuconych")} po jednym odsłuchu i ${brutal} ${plPlural(brutalN, "szybkie ucięcie", "szybkie ucięcia", "szybkich ucięć")} poniżej 5 s. Zero litości dla debiutantów.`
        : /* TODO-PL */ `Your top ${topN} took ${top10}% of your year. New artists need an appointment.`,
      greenFlag: `${comp}% utworów leci dalej niż 30 s - przy „${topTrack}” cierpliwość jeszcze Ci nie siadła.`,
    };
  }
  return {
    tagline: fewSkips
      ? `You almost never skip. ${topArtist} gets your full, undivided attention.`
      : `You skipped ${brutal} tracks under 5 seconds just to run back to ${topArtist}.`,
    redFlag: ghostAndSkip
      ? `${onePlay} artists ghosted after one play and ${brutal} tracks killed under 5 seconds. Brutal audience.`
      : `Your top ${topN} took ${top10}% of your year. New artists need an appointment.`,
    greenFlag: `${comp}% of tracks clear 30 seconds, and "${topTrack}" actually kept your attention.`,
  };
}

/** `year` is optional so existing callers keep compiling; without it the copy has no year. */
export function getDiscoveriesRoast(lang: Lang, year?: number): {
  headline: string;
  breakthroughsKicker: string;
  veteransKicker: string;
} {
  if (lang === "pl") {
    return {
      headline: "Świeże zauroczenia kontra stare nawyki",
      breakthroughsKicker: `${year ? `NOWI W ${year}` : "NOWI W TYM ROKU"} · MIŁOŚĆ OD PIERWSZEGO KLIKU`,
      veteransKicker: "WETERANI · CO NAJMNIEJ 3 LATA BEZ ROZWODU",
    };
  }
  return {
    headline: "New obsessions vs old habits",
    breakthroughsKicker: `${year ? `NEW IN ${year}` : "NEW THIS YEAR"} · INSTANT OBSESSION`,
    veteransKicker: "VETERANS · 3+ YEARS, ZERO BREAKUPS",
  };
}
