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
  { id: "intro", pl: "2026 bez cenzury", en: "2026 Unfiltered" },
  { id: "minutes", pl: "Minuty w przeliczeniu", en: "48k Min & Time Trade" },
  { id: "microgenres", pl: "Mikrogatunki i zwroty akcji", en: "Microgenres & Whiplash" },
  { id: "cities", pl: "Miasta i nocna zmiana", en: "Sound Cities & 3 AM" },
  { id: "eras", pl: "Wiek muzyczny i fazy roku", en: "New Music & Eras" },
  { id: "top-artist", pl: "Quiz i artysta #1", en: "Quiz & #1 Artist" },
  { id: "top-artists", pl: "Pierwsza piątka roku", en: "The Inner Circle" },
  { id: "top-tracks", pl: "Pięć numerów na pętli", en: "Top 5 Anthems" },
  { id: "obsessions", pl: "Maratony i rekordy roku", en: "Marathons & Peak Day" },
  { id: "personality", pl: "Archetyp i czerwone flagi", en: "Red Flag & Habits" },
  { id: "discoveries", pl: "Odkrycia i stała ekipa", en: "Rent-Free vs 5-Yr OGs" },
  { id: "summary", pl: "Karta podsumowania", en: "Player Card (IG)" },
];
