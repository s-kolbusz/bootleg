import { fmtDec, fmtHours, fmtNum, plPlural } from "./i18n";
import { isScattered, isTinyCircle } from "./takeout/copy";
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
      ? `${days} ${plPlural(days, "dzień", "dni", "dni")} z muzyką, ${avgTxt} dziennie. Późny start, a słuchawki już wyrabiają nadgodziny.`
      : `${days} ${days === 1 ? "day" : "days"} and ${avgTxt} a day since you showed up. Late to the party, loud on arrival.`;
  }
  if (lang === "pl") {
    return days >= 250
      ? `${days} dni w roku i ${avgTxt} dziennie. Słuchawki zgłosiły nadgodziny.`
      : `${days} ${plPlural(days, "dzień", "dni", "dni")} z muzyką i ${avgTxt} dziennie. Cisza nie miała tu wiele do powiedzenia.`;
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
      ? "Każdy wykonawca dostał drugą szansę. Algorytm może odwołać terapię."
      : "Not one artist left after a single play. Everybody got a second listen.";
  }
  if (ghost < 15) {
    return lang === "pl"
      ? `Tylko ${ghost}% wykonawców na jeden raz. Algorytm może odwołać terapię.`
      : `Only ${ghost}% one-play artists. You know what you like and you are not taking questions.`;
  }
  if (lang === "pl") {
    return `${ghost}% wykonawców na jeden raz. Twój algorytm potrzebuje terapii.`;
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
          ? `Mapa brzmień wskazuje: ${topCities[0].name_pl}`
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
      ? `${fmtNum(artist.plays, lang)} ${plPlural(artist.plays, "odsłuch", "odsłuchy", "odsłuchów")} w ${artist.active_days} ${plPlural(artist.active_days, "dzień", "dni", "dni")} (${hours}). Nawet lider nie gra solo.`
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
      eyebrow: "ZŁODZIEJE TWOJEGO CZASU",
      headline: count >= 5 ? "Piątka z zakazem opuszczania kolejki" : `${count} ${plPlural(count, "wykonawca", "wykonawców", "wykonawców")} z kluczem do kolejki`,
      roles: [
        "Głośnik na wyłączność",
        "Stały punkt programu",
        "Nocny dyżur w słuchawkach",
        "Wchodzi bez kolejki",
        "Gość, który został",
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
  return lang === "pl" ? "Rok miał te pięć refrenów" : "Five tracks you refused to let rest";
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
      marathonSub: short ? "bez ani jednej przerwy" : "Słuchawki prosiły o przerwę. Nie dostały jej.",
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
  const scattered = isScattered(artistsN, data.overview.top10_artists_share_pct);

  if (lang === "pl") {
    return {
      tagline: fewSkips
        ? `Przy „${topArtist}” rzadko wciskasz „dalej”. Pełny kredyt zaufania.`
        : `${brutal} ${plPlural(brutalN, "utwór pominięty", "utwory pominięte", "utworów pominiętych")} przed 5. sekundą, a potem powrót do „${topArtist}”. Kolejka lubi dramy.`,
      redFlag: ghostAndSkip
        ? `${onePlay} ${plPlural(onePlayN, "wykonawca na jedną randkę", "wykonawców na jedną randkę", "wykonawców na jedną randkę")}; ${brutal} ${plPlural(brutalN, "szybkie pominięcie", "szybkie pominięcia", "szybkich pominięć")} przed 5. sekundą. Casting bez dogrywek.`
        : tinyCircle
          ? `Cały rok z ${artistsN} ${plPlural(artistsN, "wykonawcą", "wykonawcami", "wykonawcami")}. Lista gości zamknięta.`
          : scattered
          ? `${fmtNum(artistsN, lang)} wykonawców, a top 10 zgarnęło tylko ${top10}%. Każdy dostaje swoją szansę, nikt nie dostaje pierścionka.`
            : `Pierwsze ${topN} miejsc zgarnęło ${top10}% odsłuchów. Nowi muszą wziąć numerek.`,
      greenFlag: `${comp}% utworów gra u Ciebie ponad 30 s. „${topTrack}” ma stałą rezerwację.`,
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
        : scattered
          ? `${fmtNum(artistsN, lang)} artists, and your top 10 shared just ${top10}%. Commitment issues, but with great taste.`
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
        : "Nowe zauroczenia kontra stali bywalcy",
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

/*
 * New cards, batch 1 (spec etap 3, ch. 10 step 5): the fallback "roast" lines,
 * used until the text pool replaces them. Polish lines by ChatGPT, rated by agy.
 */

/** `sameAsCard11`: the #1 is also the first veteran on card 11 (spec U5), so the line can nod to it. */
/** `kickers`: one per runner-up row (#2..#4). */
export function getMostLoyalRoast(lang: Lang, name: string, sameAsCard11: boolean): { eyebrow: string; headline: string; kickers: string[] } {
  if (lang === "pl") {
    return {
      eyebrow: "STAŁY ZWIĄZEK",
      headline: sameAsCard11 ? `${name}: znowu tutaj? Widzimy to.` : `${name} ma już klucze do Twojego mieszkania`,
      kickers: ["Meldunek w kolejce", "Stały element wystroju", "Wciąż tu jest"],
    };
  }
  return {
    eyebrow: "LONG-TERM RELATIONSHIP",
    headline: sameAsCard11 ? `${name} again. Yes, we noticed.` : `${name} has a key to your place`,
    kickers: ["Pays rent in your queue", "Part of the furniture", "Still here, somehow"],
  };
}

/** `daysMode`: the track is card 09's one-day loop too, so the line is about the days, not the record. */
export function getLoopOfYearRoast(lang: Lang, daysMode: boolean): { eyebrow: string; headline: string } {
  if (lang === "pl") {
    return {
      eyebrow: "PRZYCISK POWTÓRKI ZŁOŻYŁ SKARGĘ",
      headline: daysMode ? "To nie był wybryk. To styl życia." : "Jeden utwór, zero hamulców",
    };
  }
  return {
    eyebrow: "THE REPEAT BUTTON FILED A COMPLAINT",
    headline: daysMode ? "Not a one-off. A lifestyle." : "One song, zero self-control",
  };
}

/** `kickers`: one per "also came back" row. */
export function getComebacksRoast(lang: Lang, name: string): { eyebrow: string; headline: string; kickers: string[] } {
  if (lang === "pl") {
    return {
      eyebrow: "MÓWISZ, ŻE TO KONIEC",
      headline: `${name}: niby koniec, a wciąż wraca na playlistę`,
      kickers: ["Miała być przerwa", "Jeszcze jeden raz"],
    };
  }
  return { eyebrow: "SAID IT WAS OVER", headline: `${name}: the ex you keep texting`, kickers: ["You said never again", "One more time, apparently"] };
}

/** `kickers`: one per "also on the way up" row. */
export function getRiseRoast(lang: Lang, name: string): { eyebrow: string; headline: string; kickers: string[] } {
  if (lang === "pl") {
    return {
      eyebrow: "OD GOŚCIA DO WSPÓŁLOKATORA",
      headline: `${name}: miało być na chwilę, a zostaje na dobre`,
      kickers: ["Nagle wszędzie", "Nikt nie zapraszał"],
    };
  }
  return { eyebrow: "FROM GUEST TO ROOMMATE", headline: `${name} moved in and never left`, kickers: ["Suddenly everywhere", "Who let them in?"] };
}

/** `kickers`: one per "also fading out" row. */
export function getDropRoast(lang: Lang, name: string): { eyebrow: string; headline: string; kickers: string[] } {
  if (lang === "pl") {
    return {
      eyebrow: "TO NIE ONI, TO TY",
      headline: `${name}: cisza po Twojej stronie`,
      kickers: ["Bez pożegnania", "Nawet nie odpisuje"],
    };
  }
  return { eyebrow: "IT'S NOT THEM, IT'S YOU", headline: `${name} got left on read`, kickers: ["Ghosted", "Left on read, too"] };
}

/*
 * New cards, batch 2 (SEB-524): the fallback "roast" lines. The Polish lines
 * are English placeholders (PL-TODO) until ChatGPT writes them.
 */

/** `replayed`: the track was played again later in the year. */
export function getFirstTrackRoast(lang: Lang, title: string, replayed: boolean): { eyebrow: string; headline: string } {
  if (lang === "pl") {
    return {
      eyebrow: "NEW YEAR, SAME YOU", // PL-TODO
      headline: replayed ? `Resolution no. 1: ${title}` : `Played once, then ghosted: ${title}`, // PL-TODO
    };
  }
  return {
    eyebrow: "NEW YEAR, SAME YOU",
    headline: replayed ? `Resolution no. 1: ${title}` : `Played once, then ghosted: ${title}`,
  };
}

/** `kickers`: one per set row. */
export function getLongFormsRoast(lang: Lang): { eyebrow: string; headline: string; kickers: string[] } {
  if (lang === "pl") {
    return {
      eyebrow: "ATTENTION SPAN: SUSPICIOUSLY LONG", // PL-TODO
      headline: "You sat through the whole set. Again.", // PL-TODO
      kickers: ["Front row from the couch", "No skipping to the drop", "An hour? Sure, why not", "The long way round"], // PL-TODO
    };
  }
  return {
    eyebrow: "ATTENTION SPAN: SUSPICIOUSLY LONG",
    headline: "You sat through the whole set. Again.",
    kickers: ["Front row from the couch", "No skipping to the drop", "An hour? Sure, why not", "The long way round"],
  };
}

/** `kickers`: one per "other guests" row. */
export function getTopGuestRoast(lang: Lang, name: string): { eyebrow: string; headline: string; kickers: string[] } {
  if (lang === "pl") {
    return {
      eyebrow: "PLUS ONE OF THE YEAR", // PL-TODO
      headline: `Never hosts, always shows up: ${name}`, // PL-TODO
      kickers: ["Also on the guest list", "Plus one, again"], // PL-TODO
    };
  }
  return {
    eyebrow: "PLUS ONE OF THE YEAR",
    headline: `Never hosts, always shows up: ${name}`,
    kickers: ["Also on the guest list", "Plus one, again"],
  };
}

/** `sameAsCard08`: the song is also card 08's #1 track, so the line nods to it. `kickers`: one per runner-up row. */
export function getYearLongTrackRoast(lang: Lang, title: string, sameAsCard08: boolean): { eyebrow: string; headline: string; kickers: string[] } {
  if (lang === "pl") {
    return {
      eyebrow: "LEASE RENEWED EVERY MONTH", // PL-TODO
      headline: sameAsCard08 ? `Your #1, and it never went home: ${title}` : `Refused to leave: ${title}`, // PL-TODO
      kickers: ["Also overstayed", "Wouldn't leave either"], // PL-TODO
    };
  }
  return {
    eyebrow: "LEASE RENEWED EVERY MONTH",
    headline: sameAsCard08 ? `Your #1, and it never went home: ${title}` : `Refused to leave: ${title}`,
    kickers: ["Also overstayed", "Wouldn't leave either"],
  };
}

/** `kickers`: one per "also searched" row. */
export function getSearchedRoast(lang: Lang, name: string): { eyebrow: string; headline: string; kickers: string[] } {
  if (lang === "pl") {
    return {
      eyebrow: "NO ALGORITHM TO BLAME", // PL-TODO
      headline: `Typed in on purpose: ${name}`, // PL-TODO
      kickers: ["Typed out letter by letter", "Autocomplete knows you", "No one made you do it"], // PL-TODO
    };
  }
  return {
    eyebrow: "NO ALGORITHM TO BLAME",
    headline: `Typed in on purpose: ${name}`,
    kickers: ["Typed out letter by letter", "Autocomplete knows you", "No one made you do it"],
  };
}
