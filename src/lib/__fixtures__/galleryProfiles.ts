/**
 * The synthetic listening profiles of the dev card gallery (a light listener,
 * US pop, heavy, first year, loop, night owl). Shared by
 * scripts/gallery/build-datasets.ts (writes public/gallery/*.json) and by the
 * archetype tests, so both always look at the same histories.
 */
import type { ListeningProfile, ProfileArtist } from "./synthetic";

const tracks = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix} ${["Lights", "Static", "Run", "Hollow", "Gold", "Fever", "Echo", "Drift", "Ghost", "Rain", "Heat", "Tide"][i % 12]}${i >= 12 ? ` ${i}` : ""}`);

function artists(names: string[], opts: { decay?: number; tracks?: number } = {}): ProfileArtist[] {
  const decay = opts.decay ?? 0.82;
  return names.map((name, i) => ({ name, weight: Math.pow(decay, i), tracks: tracks(name.split(" ")[0], opts.tracks ?? 8) }));
}

/** A long tail of made-up artists played once or twice (real histories have hundreds). */
function tail(n: number, seed: string, weight = 0.012): ProfileArtist[] {
  const A = ["Silver", "Quiet", "Electric", "Paper", "Hollow", "Lucky", "Velvet", "Wild", "Pale", "Golden", "Broken", "Lazy", "Cosmic", "Tiny", "Neon", "Rusty"];
  const B = ["Owls", "Harbor", "Tigers", "Satellites", "Parade", "Machines", "Rivers", "Saints", "Lanterns", "Engines", "Comets", "Foxes", "Orchards", "Signals"];
  return Array.from({ length: n }, (_, i) => {
    const name = `${A[(i * 7 + seed.length) % A.length]} ${B[(i * 5 + 3) % B.length]}${i >= A.length * 2 ? ` ${i}` : ""}`;
    return { name, weight, tracks: [`${name.split(" ")[1]} Song`, `${name.split(" ")[0]} Song`] };
  });
}

const NIGHT_HOURS = [6, 6, 5, 4, 3, 0.4, 0.1, 0.1, 0.1, 0.2, 0.2, 0.3, 0.4, 0.4, 0.4, 0.5, 0.5, 0.6, 0.8, 1, 1.4, 2, 3, 4.5];

const SETS = [
  { title: "Kobosil | Boiler Room Berlin DJ Set", channel: "Boiler Room", minutes: 62 },
  { title: "Fred again.. | Live Set at Alexandra Palace", channel: "Fred again.. Official", minutes: 75 },
  { title: "Amelie Lens - Cercle Live Set", channel: "Cercle", minutes: 90 },
  { title: "Overmono DJ Set | Boiler Room London", channel: "Boiler Room", minutes: 58 },
  { title: "Four Tet - Live at Printworks (DJ Set)", channel: "Four Tet Music", minutes: 80 },
];

/** US/English pop listener: nobody here is in the scene dictionary. */
const US_POP = [
  "The Midnight Cartographers of Lake Avalon", // 41 chars: long-name stress test, deliberately #1
  "Maya Quinn",
  "Harbor Lights",
  "Jackson Reyes",
  "Velvet Arcade",
  "Lila Monroe",
  "The Paper Lanterns",
  "Nova Fjord",
  "Copper & Clay",
  "Sienna Blake",
  "Golden Hour Club",
  "Ezra Vale",
  "Neon Prairie",
  "Juniper Hart",
  "Static Bloom",
  "Owen Hollis",
  "Pastel Ghosts",
  "Riley Shore",
  "Brightside Avenue",
  "Mara Ellison",
  "Coastline Kids",
  "Tessa Wren",
  "Summer Static",
  "Wilder Moon",
  "Fable & Fern",
  "Ivy Calloway",
  "Low Tide Society",
  "Daniel Ashby",
  "Crimson Atlas",
  "Hazel North",
];

const LONG_TRACK = "Everything I Never Said to You at the Last Station (Acoustic Version)";

export const GALLERY_PROFILES: Record<string, { label: string; profile: ListeningProfile; extra?: ListeningProfile[] }> = {
  "a-light": {
    label: "Light listener: ~300 plays, 12 artists, one year, no regular YouTube",
    profile: {
      seed: "a-light",
      from: "2026-01-12",
      to: "2026-11-28",
      plays: 300,
      activeDayProb: 0.22,
      artists: artists(
        ["Dawid Podsiadło", "Maya Quinn", "sanah", "Harbor Lights", "Taylor Swift", "Nova Fjord", "Ezra Vale", "Lila Monroe", "Kortez", "Static Bloom", "Owen Hollis", "Tessa Wren"],
        { decay: 0.78, tracks: 5 }
      ),
      skipProb: 0.06,
    },
  },
  "b-us-pop": {
    label: "English/US pop: unknown artists, ~5k plays, 2 years",
    profile: {
      seed: "b-us-pop",
      from: "2026-01-02",
      to: "2026-12-03",
      plays: 5000,
      activeDayProb: 0.62,
      artists: (() => {
        const list = artists(US_POP, { decay: 0.9, tracks: 10 });
        list[1].tracks[0] = LONG_TRACK;
        return [...list, ...tail(260, "b")];
      })(),
      skipProb: 0.07,
    },
    extra: [
      { seed: "b-us-pop-2025", from: "2025-02-01", to: "2025-12-30", plays: 2600, activeDayProb: 0.5, artists: artists(US_POP.slice(4, 22), { decay: 0.9, tracks: 10 }), skipProb: 0.07 },
    ],
  },
  "c-heavy": {
    label: "Heavy listener: ~20k plays, 4 years, lots of regular-YouTube sets",
    profile: {
      seed: "c-heavy",
      from: "2026-01-01",
      to: "2026-12-04",
      plays: 20000,
      activeDayProb: 0.95,
      artists: [
        ...artists(
          [
            "Kizo", "Fred again", "Taco Hemingway", "Central Cee", "Kobosil", "Travis Scott", "Sabrina Carpenter", "Bad Bunny",
            "Overmono", "Mata", "Velvet Arcade", "Amelie Lens", "Burna Boy", "NewJeans", "Jul", "Harbor Lights", "Four Tet",
            "Dawid Podsiadło", "Skepta", "Kendrick Lamar", "Billie Eilish", "Bicep", "Coastline Kids", "Gibbs", "Kaz Bałagane",
          ],
          { decay: 0.9, tracks: 12 }
        ),
        { name: "Pastel Ghosts", weight: 0.9, tracks: tracks("Pastel", 6), from: "2026-05-01", to: "2026-08-31" },
        { name: "Riley Shore", weight: 0.5, tracks: tracks("Riley", 6), from: "2026-01-01" },
        ...tail(700, "c", 0.006),
      ],
      skipProb: 0.12,
      regularYt: { prob: 1, sets: SETS },
    },
    extra: [
      {
        seed: "c-heavy-past",
        from: "2023-01-02",
        to: "2025-12-31",
        plays: 16000,
        activeDayProb: 0.8,
        artists: artists(["Kizo", "Taco Hemingway", "Mata", "Travis Scott", "Central Cee", "Gibbs", "Kaz Bałagane", "Kendrick Lamar", "Kobosil", "Skepta"], { decay: 0.88, tracks: 12 }),
        skipProb: 0.12,
        regularYt: { prob: 0.6, sets: SETS },
      },
    ],
  },
  "d-first-year": {
    label: "First-year user: data only Aug-Dec of the current year",
    profile: {
      seed: "d-first-year",
      from: "2026-08-14",
      to: "2026-12-04",
      plays: 1400,
      activeDayProb: 0.7,
      artists: artists(
        ["Bedoes 2115", "Young Leosia", "Maya Quinn", "Otsochodzi", "Jackson Reyes", "Szpaku", "Lila Monroe", "Velvet Arcade", "OKI", "Neon Prairie", "Sienna Blake", "Wilder Moon", "Hazel North", "Juniper Hart"],
        { decay: 0.82, tracks: 8 }
      ).concat(tail(90, "d")),
      skipProb: 0.08,
    },
  },
  "e-loop": {
    label: "Loop maniac: one track replayed obsessively, few artists",
    profile: {
      seed: "e-loop",
      from: "2026-02-01",
      to: "2026-11-30",
      plays: 2200,
      activeDayProb: 0.55,
      artists: [
        { name: "Ezra Vale", weight: 6, tracks: ["Paper Moon"] },
        { name: "Tessa Wren", weight: 1, tracks: ["Hold the Line", "Lowlands", "Quiet Hours"] },
        { name: "Owen Hollis", weight: 0.6, tracks: ["Fireline", "Saltwater"] },
        { name: "Mara Ellison", weight: 0.3, tracks: ["Little Wars"] },
      ],
      repeatProb: 0.72,
      skipProb: 0.02,
    },
  },
  "f-night-owl": {
    label: "Night owl: most plays 00-04, weekends",
    profile: {
      seed: "f-night-owl",
      from: "2025-03-01",
      to: "2026-12-01",
      plays: 3500,
      activeDayProb: 0.32,
      weekdayWeights: [0.25, 0.25, 0.3, 0.4, 0.9, 2.6, 2.6],
      hourWeights: NIGHT_HOURS,
      artists: artists(
        ["Amelie Lens", "Kobosil", "Charlotte de Witte", "Ben Klock", "Static Bloom", "Low Tide Society", "Ellen Allien", "Crimson Atlas", "Neon Prairie", "Boys Noize", "Summer Static", "Daniel Ashby"],
        { decay: 0.85, tracks: 9 }
      ).concat(tail(120, "f")),
      skipProb: 0.05,
      regularYt: { prob: 0.3, sets: SETS },
    },
  },
  "h-extreme": {
    label: "Extreme: ~60k plays, ~2,500 artists, music almost every waking hour, heavy skipping, 5 years",
    profile: {
      seed: "h-extreme",
      from: "2026-01-01",
      to: "2026-12-04",
      plays: 60000,
      activeDayProb: 0.99,
      hourWeights: [3, 2.6, 2, 1.4, 0.8, 0.6, 1, 2, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5, 2.6, 2.8, 3, 3, 3, 3, 3],
      artists: artists(
        ["Kaz Balagane", "The Midnight Cartographers of Lake Avalon", "Amelie Lens", "Maya Quinn", "Kobosil", "Harbor Lights", "Ezra Vale", "Static Bloom", "Tessa Wren", "Low Tide Society", "Ellen Allien", "Crimson Atlas"],
        { decay: 0.9, tracks: 14 }
      ).concat(tail(2500, "h", 0.02)),
      skipProb: 0.22,
      repeatProb: 0.15,
      regularYt: { prob: 0.4, sets: SETS },
    },
    extra: [
      { seed: "h-2022", from: "2022-01-01", to: "2025-12-31", plays: 40000, activeDayProb: 0.9, artists: artists(["Kaz Balagane", "Amelie Lens", "Kobosil", "Ezra Vale", "Static Bloom"], { tracks: 10 }).concat(tail(400, "h0")) },
    ],
  },
  "j-history": {
    label: "Four years with a story: a loyal favourite, a riser, a breakup, comebacks, loops, a guest, sets and searches (the new cards)",
    profile: {
      seed: "j-history",
      from: "2023-01-01",
      to: "2026-12-20",
      plays: 14000,
      activeDayProb: 0.75,
      artists: artists(["Nova Fjord", "Kizo", "Moss Choir", "Harbor Lights", "Static Bloom", "Tessa Wren"], { decay: 0.8, tracks: 10 })
        .concat([
          // rise: known in 2025, big in 2026
          { name: "Juniper Static", weight: 0.06, tracks: tracks("Juniper", 6), from: "2025-01-01", to: "2025-12-31" },
          { name: "Juniper Static", weight: 0.9, tracks: tracks("Juniper", 6), from: "2026-01-01" },
          // drop: big in 2025, almost gone in 2026
          { name: "The Midnight Cartographers of Lake Avalon", weight: 0.3, tracks: tracks("Midnight", 6), from: "2024-06-01", to: "2025-12-31" },
          { name: "The Midnight Cartographers of Lake Avalon", weight: 0.03, tracks: tracks("Midnight", 6), from: "2026-01-01", to: "2026-03-01" },
        ])
        // comebacks: a few days on, weeks off
        .concat(
          ["2025-11-02", "2026-01-10", "2026-03-01", "2026-04-20", "2026-07-05", "2026-10-01"].map((from) => {
            const [y, m, d] = from.split("-").map(Number);
            const end = new Date(y, m - 1, d + 4);
            const to = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, "0")}-${String(end.getDate()).padStart(2, "0")}`;
            return { name: "Velvet Kettle", weight: 1.2, tracks: tracks("Velvet", 4), from, to };
          })
        )
        // top-guest: one guest on several artists' tracks, a second guest on two
        .concat([
          { name: "Nova Fjord", weight: 0.1, tracks: ["Harbor Nights (feat. Gibbs Marlowe)", "Paper Moon (feat. Gibbs Marlowe & Tessa Wren)"] },
          { name: "Kizo", weight: 0.07, tracks: ["Glass Hours (feat. Gibbs Marlowe)"] },
          { name: "Moss Choir", weight: 0.05, tracks: ["Low Tide (feat. Tessa Wren)", "Slow Parade (feat. Gibbs Marlowe)"] },
        ])
        .concat(tail(150, "j")),
      skipProb: 0.06,
      loopProb: 0.02,
      // long-forms: sets with a known length; searched: the artist typed in before the play
      longForms: { prob: 0.07, sets: SETS },
      searchProb: 0.012,
    },
  },
  "i-minimal": {
    label: "Minimal: ~60 plays, 3 artists, Jan-Mar only, never skips",
    profile: {
      seed: "i-minimal",
      from: "2026-01-10",
      to: "2026-03-20",
      plays: 60,
      activeDayProb: 0.25,
      artists: [
        { name: "Maya Quinn", weight: 3, tracks: ["Gold", "Rain"] },
        { name: "Owen Hollis", weight: 1, tracks: ["Fireline"] },
        { name: "Mara Ellison", weight: 0.5, tracks: ["Little Wars"] },
      ],
      skipProb: 0,
    },
  },
};
