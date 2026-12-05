/**
 * Card test gallery: builds synthetic listening datasets with the REAL browser
 * parsing core (TakeoutEngine, inline, like scripts/real-data-check.ts) and
 * writes them to public/gallery/*.json. No real personal data: every history
 * is generated from src/lib/__fixtures__/synthetic.ts profiles.
 *
 *   pnpm exec tsx scripts/gallery/build-datasets.ts
 *
 * Then open the dev server at /#gallery (see src/gallery/Gallery.tsx) or run
 * scripts/gallery/capture.cjs to screenshot every card.
 */
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { TakeoutEngine } from "../../src/lib/takeout/engine";
import type { NamedBlob } from "../../src/lib/takeout/zip";
import type { WrappedDataset } from "../../src/types/wrapped";
import { makeHtml, makeProfilePlays, type ListeningProfile, type ProfileArtist } from "../../src/lib/__fixtures__/synthetic";

const OUT = "public/gallery";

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

const profiles: Record<string, { label: string; profile: ListeningProfile; extra?: ListeningProfile[] }> = {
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
};

async function build(id: string, profile: ListeningProfile, extra: ListeningProfile[] = []): Promise<WrappedDataset> {
  const html = makeHtml([...extra.flatMap((x) => makeProfilePlays(x)), ...makeProfilePlays(profile)]);
  const blob = new Blob([html]);
  const file: NamedBlob = { name: "watch-history.html", size: blob.size, slice: (a?: number, b?: number) => blob.slice(a, b) };
  const engine = new TakeoutEngine();
  const { dataset, info } = await engine.parse([file]);
  console.log(
    `${id.padEnd(14)} year ${dataset.meta.year}  plays ${dataset.overview.valid_plays}  artists ${dataset.overview.unique_artists}  ` +
      `regularYt ${info.regularYtPlays}  years ${dataset.multi_year.map((y) => y.year).join(",")}  cities ${dataset.sound_cities.length}  ` +
      `scenes ${dataset.overview.total_microgenres}  breakouts ${dataset.eras.filter((e) => e.breakout_artist).length}  veterans ${dataset.veteran_artists.length}`
  );
  return dataset;
}

/** Fake enrichment: images/covers point at files in public/media, listening age set. */
function fakeEnrich(ds: WrappedDataset, media: { artists: string[]; covers: string[] }): WrappedDataset {
  const out: WrappedDataset = JSON.parse(JSON.stringify(ds));
  const art = (name: string) => `/media/artists/${media.artists[Math.abs(hash(name)) % media.artists.length]}`;
  const cov = (key: string) => `/media/covers/${media.covers[Math.abs(hash(key)) % media.covers.length]}`;
  const fixArtist = <T extends { name: string; image: string | null }>(a: T) => ({ ...a, image: art(a.name) });
  out.top_artists = out.top_artists.map(fixArtist);
  out.top_tracks = out.top_tracks.map((t, i) => ({ ...t, cover: cov(t.title + t.artist), year: 2010 + (i % 16) }));
  out.quiz_top_artist = out.quiz_top_artist.map(fixArtist);
  out.breakthrough_artists = out.breakthrough_artists.map(fixArtist);
  out.veteran_artists = out.veteran_artists.map(fixArtist);
  out.obsessions.artist_marathons = out.obsessions.artist_marathons.map((m) => ({ ...m, image: art(m.artist) }));
  out.obsessions.longest_loop.cover = cov(out.obsessions.longest_loop.title);
  out.obsessions.most_consistent = out.obsessions.most_consistent.map(fixArtist);
  out.eras = out.eras.map((e) => ({
    ...e,
    top_artist: e.top_artist ? fixArtist(e.top_artist) : null,
    breakout_artist: e.breakout_artist ? fixArtist(e.breakout_artist) : e.breakout_artist,
    top_track: e.top_track ? { ...e.top_track, cover: cov(e.top_track.title + e.top_track.artist) } : null,
  }));
  out.sound_cities = out.sound_cities.map((c) => ({ ...c, top_artists: c.top_artists.map(fixArtist) }));
  out.microgenres = out.microgenres.map((m) => ({ ...m, top_artists: m.top_artists.map(fixArtist) }));
  out.competitive.listening_age = 7;
  out.competitive.mean_release_year = 2019;
  out.competitive.listening_age_basis_pl = "Średni rok wydania 2019 (42 utwory z datą)";
  out.competitive.listening_age_basis_en = "Mean release year 2019 (42 dated tracks)";
  out.overview.dated_tracks_count = 42;
  out.overview.median_release_year = 2019;
  out.overview.fresh_2025_2026_pct = 31;
  out.competitive.oldest_throwback = { ...out.top_tracks[4], year: 1998 };
  return out;
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h;
}

await mkdir(OUT, { recursive: true });
const index: { id: string; label: string; src?: string }[] = [];
for (const [id, { label, profile, extra }] of Object.entries(profiles)) {
  const ds = await build(id, profile, extra);
  await writeFile(`${OUT}/${id}.json`, JSON.stringify(ds));
  index.push({ id, label });
  if (id === "b-us-pop") {
    const media = {
      artists: (await readdir("public/media/artists")).filter((f) => f.endsWith(".jpg")).sort(),
      covers: (await readdir("public/media/covers")).filter((f) => f.endsWith(".jpg")).sort(),
    };
    await writeFile(`${OUT}/b-us-pop-enriched.json`, JSON.stringify(fakeEnrich(ds, media)));
    index.push({ id: "b-us-pop-enriched", label: "English/US pop with fake enrichment (images from /media, listening age 7)" });
  }
}
// g: the owner's demo, as-is
// g: the owner's demo, as-is (served from its own path, not copied)
index.push({ id: "g-demo", label: "Owner's demo (public/data/wrapped-2026.json as-is)", src: "/data/wrapped-2026.json" });
await writeFile(`${OUT}/index.json`, JSON.stringify(index, null, 2));
console.log(`wrote ${index.length} datasets to ${OUT}/`);
