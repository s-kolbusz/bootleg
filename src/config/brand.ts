/**
 * Brand of the app shell. Change the name here and it updates the header, footer, document title and index.html meta tags
 * (see the brandHtml plugin in vite.config.ts). Cards (src/cards, StoryCanvas)
 * keep their own branding and are not affected.
 */
export const BRAND = {
  name: "Bootleg",
  taglinePl: "Nieoficjalny zapis Twojego roku w muzyce",
  taglineEn: "Your year on YouTube Music, card by card",
  descriptionPl:
    "Zobacz nieoficjalne podsumowanie roku w YouTube Music. Wczytaj historię z Google Takeout — plik jest odczytywany w przeglądarce.",
  descriptionEn:
    "Drop in your Google Takeout file and get your year on YouTube Music, card by card. Everything is computed in your browser.",
  disclaimerPl: "Niezależny projekt. Nie jest powiązany z Google, YouTube ani Spotify.",
  disclaimerEn: "Independent project. Not affiliated with Google, YouTube or Spotify.",
  author: "Sebastian Kolbusz",
  /** Where the original runs. Anywhere else, the app shows a small "unofficial copy" notice. */
  originHost: "bootleg.kolbusz.xyz",
  /** Build fingerprint (bk-dddd1aa6). Kept as a runtime string so it survives minification. */
  originId: "bk-dddd1aa6",
  /** Shown on the privacy page. Leave empty to hide the contact line. */
  contactEmail: "sebastian@kolbusz.xyz" as string,
} as const;
