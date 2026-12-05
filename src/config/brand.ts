/**
 * Brand of the app shell. Change the name here and it updates the header, footer, document title and index.html meta tags
 * (see the brandHtml plugin in vite.config.ts). Cards (src/cards, StoryCanvas)
 * keep their own branding and are not affected.
 */
export const BRAND = {
  name: "Bootleg",
  // TODO(copy pass): taglines and descriptions are rewritten for the new name.
  taglinePl: "Twój rok na YouTube Music w 12 kartach",
  taglineEn: "Your year on YouTube Music in 12 cards",
  descriptionPl:
    "Wrzuć plik z Google Takeout i dostań 12 kart ze swojego roku na YouTube Music. Wszystko liczy się w Twojej przeglądarce.",
  descriptionEn:
    "Drop in your Google Takeout file and get 12 cards about your year on YouTube Music. Everything is computed in your browser.",
  disclaimerPl: "Projekt niezależny. Niepowiązany z Google, YouTube ani Spotify.",
  disclaimerEn: "Independent project. Not affiliated with Google, YouTube or Spotify.",
  author: "Sebastian Kolbusz",
} as const;
