import { fmtDec, fmtNum, plPlural } from "./i18n";
import type { ArtistRecord, Lang, SoundCityRecord, WrappedDataset } from "../types/wrapped";

export function getIntroRoast(data: WrappedDataset, lang: Lang): string {
  const days = data.overview.active_days;
  const avgH = fmtDec(data.overview.avg_hours_per_active_day, lang);
  if (lang === "pl") {
    return days >= 250
      ? `${days}\u00a0dni w roku i ${avgH}\u00a0godz. dziennie. Słuchawki błagały o litość, a głośność i tak szła w górę.`
      : `${days}\u00a0dni i ${avgH}\u00a0godz. dziennie ze słuchawkami. Ktoś tu wyraźnie unika własnych myśli.`;
  }
  return days >= 250
    ? `${days} active days at ${avgH}h a day. Your headphones filed for overtime.`
    : `${days} days and ${avgH}h a day plugged in. Avoiding silence was a full-time sport.`;
}

export function getMinutesRoastBadge(data: WrappedDataset, lang: Lang): string {
  const days = Math.round(data.overview.nonstop_days);
  if (lang === "pl") {
    return `${days}\u00a0${plPlural(days, "DOBA", "DOBY", "DÓB")} NON STOP · KIEDY TY ŻYJESZ?`;
  }
  return `${days} NONSTOP DAYS · TOUCH GRASS SOON`;
}

export function getMicrogenresRoastSub(data: WrappedDataset, lang: Lang): string {
  const ghost = data.competitive.ghosting_pct;
  if (lang === "pl") {
    return `${ghost}% wykonawców na jedną randkę. Twój algorytm potrzebuje psychoterapii.`;
  }
  return `${ghost}% one-play artists. Even your algorithm gave up predicting you.`;
}

/** `year` is optional so existing callers keep compiling; without it the copy has no year. */
export function getCitiesRoast(
  topCities: SoundCityRecord[],
  lang: Lang,
  year?: number
): { headline: string; nightKicker: string } {
  if (lang === "pl") {
    const headline =
      topCities.length >= 2
        ? `Rano ${topCities[0].name_pl}, w nocy ucieczka do ${topCities[1].name_pl === "Berlin" ? "Berlina" : topCities[1].name_pl}`
        : `Twoja mapa ucieczek${year ? ` ${year}` : ""}`;
    return {
      headline,
      nightKicker: "NOCNA ZMIANA (23:00 - 05:00) · SEN JEST DLA SŁABYCH",
    };
  }
  const headline =
    topCities.length >= 2
      ? `Day job in ${topCities[0].name_en}, midnight escape to ${topCities[1].name_en}`
      : year
        ? `Your ${year} sound escapes`
        : "Your sound escapes";
  return {
    headline,
    nightKicker: "NIGHT SHIFT (11 PM - 5 AM) · SLEEP IS CANCELLED",
  };
}

export function getErasRoastHeadline(lang: Lang): string {
  return lang === "pl"
    ? "Trzy fazy jednej obsesji"
    : "Three phases of one obsession";
}

export function getTopArtistRoastCaption(artist: ArtistRecord, lang: Lang): string {
  const hours = fmtDec(artist.hours, lang);
  if (lang === "pl") {
    return `${fmtNum(artist.plays, lang)}\u00a0${plPlural(artist.plays, "odsłuch", "odsłuchy", "odsłuchów")} w ${artist.active_days}\u00a0dni (${hours}\u00a0godz.). Reszta playlisty nawet nie dostała głosu.`;
  }
  return `${fmtNum(artist.plays, lang)} plays across ${artist.active_days} days (${hours}h). Everybody else in your queue was just filler.`;
}

export function getTopArtistsRoast(lang: Lang): {
  eyebrow: string;
  headline: string;
  roles: string[];
} {
  if (lang === "pl") {
    return {
      eyebrow: "LUDZIE, KTÓRZY ZJEDLI TWÓJ CZAS",
      headline: "Piątka z zakazem opuszczania kolejki",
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
    headline: "Five names locked in your queue",
    roles: [
      "Full Lease on Your Speakers",
      "Permanent Free Rider",
      "Late-Night Headphone Roommate",
      "Always Cuts the Queue",
      "Refuses to Leave",
    ],
  };
}

export function getTopTracksRoastHeadline(lang: Lang): string {
  return lang === "pl"
    ? "Pięć numerów, które zajechały głośnik"
    : "Five tracks you refused to let rest";
}

export function getObsessionsRoast(
  dateStr: string,
  lang: Lang
): { eyebrow: string; headline: string; marathonSub: string } {
  if (lang === "pl") {
    return {
      eyebrow: "DIAGNOZA: BRAK PRZYCISKU PAUZY",
      headline: `${dateStr}: dzień bez ciszy (dosłownie)`,
      marathonSub: "ciągłego grania bez litości dla uszu",
    };
  }
  return {
    eyebrow: "DIAGNOSIS: NO PAUSE BUTTON FOUND",
    headline: `${dateStr}: allergic to silence`,
    marathonSub: "nonstop listening until the battery quit",
  };
}

export function getPersonalityRoast(
  data: WrappedDataset,
  lang: Lang
): { tagline: string; redFlag: string; greenFlag: string } {
  const topArtist = data.top_artists[0]?.name || "Top #1";
  const topTrack = data.top_tracks[0]?.title || "#1";
  const onePlay = fmtNum(data.overview.one_play_artists, lang);
  const brutal = fmtNum(data.overview.brutal_skips_5s, lang);
  const comp = fmtDec(data.overview.completion_rate_pct, lang);

  if (lang === "pl") {
    return {
      tagline: `Odrzucasz ${brutal}\u00a0numerów w pierwszych 5\u00a0sekundach, a potem i tak wracasz do ${topArtist}.`,
      redFlag: `${onePlay}\u00a0artystów wyrzuconych po jednym odsłuchu i ${brutal}\u00a0szybkich ucięć poniżej 5\u00a0s. Zero litości dla debiutantów.`,
      greenFlag: `${comp}% utworów leci dalej niż 30\u00a0s - przy „${topTrack}” cierpliwość jeszcze Ci nie siadła.`,
    };
  }
  return {
    tagline: `You skipped ${brutal} tracks under 5 seconds just to run back to ${topArtist}.`,
    redFlag: `${onePlay} artists ghosted after one play and ${brutal} tracks killed under 5 seconds. Brutal audience.`,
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
