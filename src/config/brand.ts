/**
 * Brand of the app shell. Change the name here and it updates the header, footer, document title and index.html meta tags
 * (see the brandHtml plugin in vite.config.ts). Cards (src/cards, StoryCanvas)
 * keep their own branding and are not affected.
 */
export const BRAND = {
  name: "Bootleg",
  taglinePl: "Nieoficjalny rok w muzyce. 12 kart.",
  taglineEn: "Your year on YouTube Music in 12 cards",
  descriptionPl:
    "Wybierz historię z Google Takeout i zobacz 12 kart o swoim roku w muzyce. Plik jest odczytywany w przeglądarce.",
  descriptionEn:
    "Drop in your Google Takeout file and get 12 cards about your year on YouTube Music. Everything is computed in your browser.",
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
