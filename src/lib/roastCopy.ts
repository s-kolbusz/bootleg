import { fmtDec, fmtHours, fmtNum, plPlural } from "./i18n";
import { isTinyCircle } from "./takeout/copy";
import { activeDayShare, hasPreviousYear } from "../cards/cardData";
import type { ArtistRecord, Lang, SoundCityRecord, WrappedDataset } from "../types/wrapped";

/**
 * "Roast" tone copy. Every claim is conditioned on the user's own numbers, so a
 * light listener is not told they never take their headphones off.
 * Every line is based on the listener's own numbers.
 */

export function getIntroRoast(data: WrappedDataset, lang: Lang): string {
  const days = data.overview.active_days;
  const avg = data.overview.avg_hours_per_active_day;
  // Under an hour a day the average is given in minutes ("12 min"), not "0,2 godz.".
  const avgTxt = fmtHours(avg, lang);
  if (avg < 1) {
    return lang === "pl"
      ? `${days} ${plPlural(days, "dzień", "dni", "dni")} z muzyką, średnio ${avgTxt} dziennie. Słuchawki odbiły kartę i poszły do domu.`
      : `${days} ${days === 1 ? "day" : "days"} at ${avgTxt} a day. Your headphones mostly worked part-time.`;
  }
  // First year on record with data starting after January: no claims about "the whole year".
  const joinedMidYear = !hasPreviousYear(data) && activeDayShare(data).since !== null;
  if (joinedMidYear && days < 250) {
    return lang === "pl"
      ? `${days} ${days === 1 ? "day" : "days"} and ${avgTxt} a day since you showed up. Late to the party, loud on arrival.` /* TODO-PL: intro roast for a first-year user whose data starts mid-year (e.g. August), listening 1+ hour a day. Slots: active days (plPlural), average per day (already formatted, e.g. "1,1 godz."). Must not say "przez cały rok"; joke about arriving late but loud, or YouTube keeping receipts only since they joined. */
      : `${days} ${days === 1 ? "day" : "days"} and ${avgTxt} a day since you showed up. Late to the party, loud on arrival.`;
  }
  if (lang === "pl") {
    return days >= 250
      ? `${days} dni w roku i ${avgTxt} dziennie. Słuchawki zgłosiły nadgodziny.`
      : `${days} ${plPlural(days, "dzień", "dni", "dni")} z muzyką i ${avgTxt} dziennie. Cisza przez cały rok stała pod drzwiami.`;
  }
  return days >= 250
    ? `${days} active days at ${avgTxt} a day. Your headphones filed for overtime.`
    : `${days} days and ${avgTxt} a day plugged in. Avoiding silence was a full-time sport.`;
}

export function getMinutesRoastBadge(data: WrappedDataset, lang: Lang): string {
  const days = Math.round(data.overview.nonstop_days);
  if (days < 2) {
    const hours = Math.round(data.overview.listened_hours);
    return lang === "pl"
      ? `${hours} ${plPlural(hours, "GODZINA", "GODZINY", "GODZIN")} ŁĄCZNIE · PRÓBA DŹWIĘKU`
      : `${hours} ${hours === 1 ? "HOUR" : "HOURS"} IN TOTAL · STILL WARMING UP`;
  }
  if (lang === "pl") {
    return `${days} ${plPlural(days, "DOBA", "DOBY", "DÓB")} CIĄGIEM · KIEDY TY ŻYJESZ?`;
  }
  return `${days} NONSTOP DAYS · TOUCH GRASS SOON`;
}

export function getMicrogenresRoastSub(data: WrappedDataset, lang: Lang): string {
  const ghost = data.competitive.ghosting_pct;
  // 0% is not a punchline: say what it means (every artist came back at least once).
  if (ghost === 0) {
    return lang === "pl"
      ? "Not one artist left after a single play. Everybody got a second listen." /* TODO-PL: card 03 roast subline when 0% of artists were played only once. Meaning: every artist got a second listen (a second date); keep the dating metaphor, no "0%". */
      : "Not one artist left after a single play. Everybody got a second listen.";
  }
  if (ghost < 15) {
    return lang === "pl"
      ? `Tylko ${ghost}% wykonawców na jedną randkę. Algorytm może odwołać sesję terapeutyczną.`
      : `Only ${ghost}% one-play artists. You know what you like and you are not taking questions.`;
  }
  if (lang === "pl") {
    return `${ghost}% wykonawców na jedną randkę. Twój algorytm potrzebuje psychoterapii.`;
  }
  return `${ghost}% one-play artists. Even your algorithm gave up predicting you.`;
}

/**
 * Cities headline + night-shift kicker. The headline only says what the data
 * says (which scene is biggest), not when it was played. `quietNights` comes
 * from hasQuietNights() in cardData, the one rule the kicker and the body text
 * share; the "sleep is cancelled" joke needs real nights.
 */
export function getCitiesRoast(
  topCities: SoundCityRecord[],
  lang: Lang,
  year?: number,
  quietNights = false
): { headline: string; nightKicker: string } {
  if (lang === "pl") {
    const headline =
      topCities.length >= 2
        ? `${topCities[0].name_pl} w roli głównej, ${topCities[1].name_pl} gościnnie`
        : topCities.length === 1
          ? `All arrows on the map point to: ${topCities[0].name_pl}` /* TODO-PL: card 04 roast headline when only one city is recognised. The city name cannot be inflected ("celują w Warszawa" was wrong): use a construction that keeps the city in the nominative, e.g. after a colon or as the subject. */
          : `Mapa brzmień${year ? ` ${year}` : ""}: kierunek nieznany`;
    return {
      headline,
      nightKicker: quietNights
        ? "NOCNA ZMIANA (23:00–05:00) · GŁÓWNIE POZA SŁUŻBĄ"
        : "NOCNA ZMIANA (23:00–05:00) · SEN JEST DLA SŁABYCH",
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
  if (eras === 2) return lang === "pl" ? "Dwie fazy jednej obsesji" : "Two phases of one obsession";
  return lang === "pl" ? "Jedna faza, zero negocjacji" : "One season, one obsession";
}

export function getTopArtistRoastCaption(artist: ArtistRecord, lang: Lang, validPlays?: number): string {
  const hours = fmtHours(artist.hours, lang);
  const share = validPlays ? (100 * artist.plays) / Math.max(1, validPlays) : 100;
  if (share < 8) {
    return lang === "pl"
      ? `${fmtNum(artist.plays, lang)} ${plPlural(artist.plays, "odsłuch", "odsłuchy", "odsłuchów")} w ${artist.active_days} ${plPlural(artist.active_days, "dzień", "dni", "dni")} (${hours}). Numer jeden wygrał casting do Twojej kolejki.`
      : `${fmtNum(artist.plays, lang)} plays across ${artist.active_days} days (${hours}). On top, but the rest of the queue put up a fight.`;
  }
  if (lang === "pl") {
    return `${fmtNum(artist.plays, lang)} ${plPlural(artist.plays, "odsłuch", "odsłuchy", "odsłuchów")} w ${artist.active_days} ${plPlural(artist.active_days, "dzień", "dni", "dni")} (${hours}). Reszta kolejki dostała miejsca stojące.`;
  }
  return `${fmtNum(artist.plays, lang)} ${artist.plays === 1 ? "play" : "plays"} across ${artist.active_days} ${artist.active_days === 1 ? "day" : "days"} (${hours}). Everybody else in your queue was just filler.`;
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
      headline: count >= 5 ? "Piątka z zakazem opuszczania kolejki" : `${count} ${plPlural(count, "wykonawca", "wykonawców", "wykonawców")} z kluczem do kolejki`,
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
      ? `${count} ${plPlural(count, "utwór bez prawa do pauzy", "utwory bez prawa do pauzy", "utworów bez prawa do pauzy")}`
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
      headline: short ? `${dateStr}: sesja bez przerwy` : `${dateStr}: dzień bez ciszy (dosłownie)`,
      marathonSub: short ? "bez ani jednej przerwy" : "Słuchawki błagały o litość, a głośność i tak szła w górę.",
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
  // With a handful of artists "the top N took 100%" is a tautology: roast the tiny circle instead.
  const tinyCircle = isTinyCircle(data.overview.unique_artists, data.overview.top10_artists_share_pct);
  const artistsN = data.overview.unique_artists;

  if (lang === "pl") {
    return {
      tagline: fewSkips
      ? `Przy „${topArtist}” rzadko wciskasz „dalej”. Ten numer ma wejściówkę bez kolejki.`
        : `${brutal} ${plPlural(brutalN, "utwór pominięty", "utwory pominięte", "utworów pominiętych")} przed 5. sekundą, a potem powrót do „${topArtist}”. Kolejka lubi dramy.`,
      redFlag: ghostAndSkip
        ? `${onePlay} ${plPlural(onePlayN, "wykonawca na jedną randkę", "wykonawców na jedną randkę", "wykonawców na jedną randkę")}; ${brutal} ${plPlural(brutalN, "szybkie pominięcie", "szybkie pominięcia", "szybkich pominięć")} przed 5. sekundą. Casting bez dogrywek.`
        : tinyCircle
          ? `${artistsN} ${artistsN === 1 ? "artist" : "artists"} all year. Your queue is a private club with no waiting list.` /* TODO-PL: card 10 roast red flag for a tiny roster (<=10 artists, or top 10 = 95%+ of plays). Slot: number of artists (plPlural). Meaning: N artists all year, the queue is a private club that takes no new members. Must not restate a share like "100%". */
          : `Pierwsze ${topN} miejsc zgarnęło ${top10}% odsłuchów. Nowi muszą wziąć numerek.`,
      greenFlag: `${comp}% utworów gra ponad 30 s. „${topTrack}” ma u Ciebie stałą rezerwację.`,
    };
  }
  return {
    tagline: fewSkips
      ? `You almost never skip. ${topArtist} gets your full, undivided attention.`
      : `You skipped ${brutal} tracks under 5 seconds just to run back to ${topArtist}.`,
    redFlag: ghostAndSkip
      ? `${onePlay} artists ghosted after one play and ${brutal} tracks killed under 5 seconds. Brutal audience.`
      : tinyCircle
        ? `${artistsN} ${artistsN === 1 ? "artist" : "artists"} all year. Your queue is a private club with no waiting list.`
        : `Your top ${topN} took ${top10}% of your year. New artists need an appointment.`,
    greenFlag: `${comp}% of tracks clear 30 seconds, and "${topTrack}" actually kept your attention.`,
  };
}

/**
 * `year` is optional so existing callers keep compiling; without it the copy has no year.
 * `hasVeterans` = the card's second block lists multi-year veterans. Without them (first
 * year, short history) it lists this year's regulars, so nothing may say "old habits".
 */
export function getDiscoveriesRoast(lang: Lang, year?: number, hasVeterans = true): {
  headline: string;
  breakthroughsKicker: string;
  veteransKicker: string;
} {
  if (lang === "pl") {
    return {
      headline: hasVeterans
        ? "Świeże zauroczenia kontra stare nawyki"
        : "New obsessions vs the daily regulars", /* TODO-PL: card 11 roast headline for users with no multi-year veterans (first year or short history). The second block then shows this year's most regular artists, so no "stare nawyki". Meaning: fresh crushes versus the daily regulars. */
      breakthroughsKicker: `${year ? `MIŁOŚĆ OD PIERWSZEGO KLIKU · ${year}` : "MIŁOŚĆ OD PIERWSZEGO KLIKU"}`,
      veteransKicker: "ZERO ROZWODU · STAŻ CO NAJMNIEJ 3 LATA",
    };
  }
  return {
    headline: hasVeterans ? "New obsessions vs old habits" : "New obsessions vs the daily regulars",
    breakthroughsKicker: `${year ? `NEW IN ${year}` : "NEW THIS YEAR"} · INSTANT OBSESSION`,
    veteransKicker: "VETERANS · 3+ YEARS, ZERO BREAKUPS",
  };
}
