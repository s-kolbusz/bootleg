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

export const fmtDateShort = (isoDate: string, lang: Lang) => {
  if (!isoDate) return "";
  const d = new Date(isoDate.length === 10 ? `${isoDate}T12:00:00` : isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat(lang === "pl" ? "pl-PL" : "en-US", {
    day: "numeric",
    month: "short",
  }).format(d);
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
  { id: "intro", pl: "Rok w skrócie", en: "2026 Unfiltered" },
  { id: "minutes", pl: "Czas z muzyką", en: "48k Min & Time Trade" },
  { id: "microgenres", pl: "Gatunki i zwroty", en: "Microgenres & Whiplash" },
  { id: "cities", pl: "Muzyczna mapa", en: "Sound Cities & 3 AM" },
  { id: "eras", pl: "Muzyczne fazy", en: "New Music & Eras" },
  { id: "top-artist", pl: "Numer jeden", en: "Quiz & #1 Artist" },
  { id: "top-artists", pl: "Najczęstsze powroty", en: "The Inner Circle" },
  { id: "top-tracks", pl: "Utwory roku", en: "Top 5 Anthems" },
  { id: "obsessions", pl: "Sesje i rekordy", en: "Marathons & Peak Day" },
  { id: "personality", pl: "Muzyczny profil", en: "Red Flag & Habits" },
  { id: "discoveries", pl: "Nowe i znajome", en: "Rent-Free vs 5-Yr OGs" },
  { id: "summary", pl: "Rok na karcie", en: "Player Card (IG)" },
];
