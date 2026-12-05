import type { ColorwayId, PosterPalette } from "../types/wrapped";

export const POSTER_PALETTES: Record<Exclude<ColorwayId, "wrapped-mix">, PosterPalette> = {
  "yt-crimson": {
    id: "yt-crimson",
    namePl: "YT Crimson",
    nameEn: "YT Crimson",
    isLight: false,
    bg: "#10080C",
    surface: "#1C0F16",
    surfaceStrong: "#28141E",
    text: "#FAF7F2",
    textMuted: "#E0BFC9",
    accent: "#FF1E42",
    accentText: "#FFFFFF",
    secondary: "#FFD23F",
    stroke: "rgba(255, 255, 255, 0.16)",
  },
  "acid-lime": {
    id: "acid-lime",
    namePl: "Acid Lime",
    nameEn: "Acid Lime",
    isLight: true,
    bg: "#C8FF2E",
    surface: "#B5EE1A",
    surfaceStrong: "#0D0E12",
    text: "#0D0E12",
    textMuted: "#2B3219",
    accent: "#0D0E12",
    accentText: "#C8FF2E",
    secondary: "#FF1E42",
    stroke: "rgba(13, 14, 18, 0.18)",
  },
  ultraviolet: {
    id: "ultraviolet",
    namePl: "Ultraviolet",
    nameEn: "Ultraviolet",
    isLight: false,
    bg: "#1D0E3A",
    surface: "#2A1652",
    surfaceStrong: "#391D6E",
    text: "#FAF7F2",
    textMuted: "#D4C2F7",
    accent: "#FF4DB8",
    accentText: "#0E071C",
    secondary: "#2EF2C9",
    stroke: "rgba(255, 255, 255, 0.18)",
  },
  "cobalt-night": {
    id: "cobalt-night",
    namePl: "Cobalt Rave",
    nameEn: "Cobalt Rave",
    isLight: false,
    bg: "#091536",
    surface: "#102152",
    surfaceStrong: "#182E6E",
    text: "#F5F8FF",
    textMuted: "#B3C7F7",
    accent: "#38BDF8",
    accentText: "#06112B",
    secondary: "#FF5C35",
    stroke: "rgba(255, 255, 255, 0.18)",
  },
  "solar-cream": {
    id: "solar-cream",
    namePl: "Solar Cream",
    nameEn: "Solar Cream",
    isLight: true,
    bg: "#F6F1E6",
    surface: "#EAE2D1",
    surfaceStrong: "#111216",
    text: "#111216",
    textMuted: "#4B4944",
    accent: "#FF2A4B",
    accentText: "#FFFFFF",
    secondary: "#1D4ED8",
    stroke: "rgba(17, 18, 22, 0.14)",
  },
};

const TANGERINE_POSTER: PosterPalette = {
  id: "tangerine-pop",
  namePl: "Tangerine",
  nameEn: "Tangerine",
  isLight: true,
  bg: "#FF5A1F",
  surface: "#E84910",
  surfaceStrong: "#111116",
  text: "#111116",
  textMuted: "#3E1404",
  accent: "#111116",
  accentText: "#FF5A1F",
  secondary: "#FFF3D6",
  stroke: "rgba(17, 17, 22, 0.18)",
};

const MINT_NOIR_POSTER: PosterPalette = {
  id: "mint-noir",
  namePl: "Mint Noir",
  nameEn: "Mint Noir",
  isLight: false,
  bg: "#071B18",
  surface: "#0E2A25",
  surfaceStrong: "#153B34",
  text: "#F4FBF8",
  textMuted: "#A9D6CC",
  accent: "#2EF2C9",
  accentText: "#061714",
  secondary: "#FFD23F",
  stroke: "rgba(46, 242, 201, 0.22)",
};

// Dynamic per-slide poster assignments when "wrapped-mix" is active (like Spotify Wrapped!)
const MIX_BY_SLIDE: PosterPalette[] = [
  POSTER_PALETTES["yt-crimson"],    // 01 Intro
  POSTER_PALETTES["acid-lime"],     // 02 Minutes (Acid Lime!)
  POSTER_PALETTES["ultraviolet"],   // 03 Microgenres Aura
  POSTER_PALETTES["cobalt-night"],  // 04 Sound Cities & 24h
  TANGERINE_POSTER,                 // 05 Seasonal Eras
  POSTER_PALETTES["yt-crimson"],    // 06 Top Artist Hero
  POSTER_PALETTES["solar-cream"],   // 07 Top 5 Artists
  MINT_NOIR_POSTER,                 // 08 Top 5 Songs
  POSTER_PALETTES["acid-lime"],     // 09 Obsessions & Loops
  POSTER_PALETTES["ultraviolet"],   // 10 Personality & No-Skip
  POSTER_PALETTES["cobalt-night"],  // 11 Breakthroughs vs Veterans
  POSTER_PALETTES["yt-crimson"],    // 12 Master Share Poster
];

export function resolveSlidePalette(colorway: ColorwayId, slideIndex: number): PosterPalette {
  if (colorway === "wrapped-mix") {
    return MIX_BY_SLIDE[slideIndex % MIX_BY_SLIDE.length];
  }
  return POSTER_PALETTES[colorway];
}

export const COLORWAY_OPTIONS: { id: ColorwayId; labelPl: string; labelEn: string; swatch: string }[] = [
  { id: "wrapped-mix", labelPl: "Mix", labelEn: "Mix", swatch: "linear-gradient(135deg, #FF1E42 0%, #C8FF2E 50%, #7C3AED 100%)" },
  { id: "yt-crimson", labelPl: "Red", labelEn: "Red", swatch: "#FF1E42" },
  { id: "acid-lime", labelPl: "Lime", labelEn: "Lime", swatch: "#C8FF2E" },
  { id: "ultraviolet", labelPl: "Violet", labelEn: "Violet", swatch: "#FF4DB8" },
  { id: "cobalt-night", labelPl: "Cobalt", labelEn: "Cobalt", swatch: "#38BDF8" },
  { id: "solar-cream", labelPl: "Cream", labelEn: "Cream", swatch: "#F6F1E6" },
];
