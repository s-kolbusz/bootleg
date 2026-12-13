import type { Lang } from "../types/wrapped";

export const fmtNum = (n: number, lang: Lang) =>
  new Intl.NumberFormat(lang === "pl" ? "pl-PL" : "en-US").format(n).replace(/ /g, "\u00a0");

export const fmtDec = (n: number, lang: Lang, maxFrac = 1) =>
  new Intl.NumberFormat(lang === "pl" ? "pl-PL" : "en-US", {
    maximumFractionDigits: maxFrac,
  })
    .format(n)
    .replace(/ /g, "\u00a0");

export const plPlural = (n: number, one: string, few: string, many: string): string => {
  const abs = Math.abs(n);
  if (!Number.isInteger(abs)) return few;
  if (abs === 1) return one;
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) return few;
  return many;
};

/**
 * A duration given in hours, for copy: under one hour it is shown in minutes
 * ("12 min"), never as "0,2 godz.". Polish always uses "godz."; English callers
 * pick their own hour unit ("h", " h", " hours").
 */
export const fmtHours = (hours: number, lang: Lang, enUnit = "h"): string => {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}\u00a0min`;
  return lang === "pl" ? `${fmtDec(hours, lang)}\u00a0godz.` : `${fmtDec(hours, lang)}${enUnit}`;
};

const parseIsoDate = (isoDate: string) => new Date(isoDate.length === 10 ? `${isoDate}T12:00:00` : isoDate);

/** Day and month: "1 maja" (Polish needs the month in the genitive after a day), "May 1". */
export const fmtDateShort = (isoDate: string, lang: Lang) => {
  if (!isoDate) return "";
  const d = parseIsoDate(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  // With a day, Intl's long Polish month is the genitive; its short form is not ("1 maj").
  return new Intl.DateTimeFormat(lang === "pl" ? "pl-PL" : "en-US", {
    day: "numeric",
    month: lang === "pl" ? "long" : "short",
  }).format(d);
};

/** The shortest readable date, for lists that must fit one line: "17.09", "Sep 17". */
export const fmtDateCompact = (isoDate: string, lang: Lang) => {
  if (lang !== "pl") return fmtDateShort(isoDate, lang);
  if (!isoDate) return "";
  const d = parseIsoDate(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const WEEKDAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
/** Grammar table, not copy: "on <weekday>" needs the accusative and "we" before "wtorek". */
const WEEKDAY_ON_PL = ["w poniedziałek", "we wtorek", "w środę", "w czwartek", "w piątek", "w sobotę", "w niedzielę"];
const WEEKDAY_EN = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/**
 * A weekday inside a sentence, from the dataset's English label ("Sun" or
 * "Sunday"): "w niedzielę" in Polish (preposition included), "Sunday" in English.
 * Returns "" for a label it does not know, so the caller can drop the clause.
 */
export const weekdayPhrase = (dayEn: string, lang: Lang): string => {
  const idx = WEEKDAY_KEYS.indexOf((dayEn || "").trim().slice(0, 3).toLowerCase());
  if (idx < 0) return "";
  return lang === "pl" ? WEEKDAY_ON_PL[idx] : WEEKDAY_EN[idx];
};

export const formatMicrogenreLabel = (raw: string) => {
  if (!raw) return "";
  const formatted = raw.charAt(0).toUpperCase() + raw.slice(1);
  return formatted
    .replace(/\bpl\b/gi, "PL")
    .replace(/\buk\b/gi, "UK")
    .replace(/\bus\b/gi, "US")
    .replace(/\bndw\b/gi, "NDW");
};

export const SLIDE_TITLES: { id: string; pl: string; en: string }[] = [
  { id: "intro", pl: "Rok, który grał", en: "2026 Unfiltered" },
  { id: "first-track", pl: "First Track of the Year", en: "First Track of the Year" }, // PL-TODO
  { id: "minutes", pl: "Czas na liczniku", en: "48k Min & Time Trade" },
  { id: "microgenres", pl: "Mikrogatunki i randki", en: "Microgenres & Whiplash" },
  { id: "cities", pl: "Mapa brzmień", en: "Sound Cities & 3 AM" },
  { id: "eras", pl: "Sezony jednej fazy", en: "New Music & Eras" },
  { id: "long-forms", pl: "Sets & Concerts", en: "Sets & Concerts" }, // PL-TODO
  { id: "top-artist", pl: "Kto zajął kolejkę", en: "Quiz & #1 Artist" },
  { id: "top-artists", pl: "Ekipa od nadgodzin", en: "The Inner Circle" },
  { id: "top-guest", pl: "Top Guest", en: "Top Guest" }, // PL-TODO
  { id: "top-tracks", pl: "Głośnik po przejściach", en: "Top 5 Anthems" },
  { id: "year-long-track", pl: "The Track That Lasted All Year", en: "The Track That Lasted All Year" }, // PL-TODO
  { id: "searched", pl: "Searched by Hand", en: "Searched by Hand" }, // PL-TODO
  { id: "obsessions", pl: "Diagnoza: brak pauzy", en: "Marathons & Peak Day" },
  { id: "loop-of-year", pl: "Pętla roku", en: "Loop of the Year" },
  { id: "comebacks", pl: "Powroty", en: "Comebacks" },
  { id: "personality", pl: "Twój archetyp", en: "Red Flag & Habits" },
  { id: "rise", pl: "Awans roku", en: "Rise of the Year" },
  { id: "drop", pl: "Rozstanie roku", en: "Breakup of the Year" },
  { id: "discoveries", pl: "Miłość od pierwszego kliku", en: "Rent-Free vs 5-Yr OGs" },
  { id: "most-loyal", pl: "Najwierniejszy wykonawca", en: "Most Loyal Artist" },
  { id: "summary", pl: "Karta słuchacza", en: "Player Card (IG)" },
];
