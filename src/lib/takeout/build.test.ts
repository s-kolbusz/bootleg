import { describe, expect, it } from "vitest";
import type { PlayEvent } from "./classify";
import { buildDataset, detectYear, LISTENING_AGE_UNKNOWN, shuffleSeeded } from "./build";
import { TakeoutError } from "./errors";
import type { ArtistInfo, TrackInfo } from "../enrich/api";
import type { HistoryEvent } from "../cards/history";

let seq = 0;
/** Events back to back; gap of each event is the time to the next one. */
function events(spec: { start: Date; gaps: number[]; artist?: (i: number) => string; title?: (i: number) => string }): PlayEvent[] {
  const out: PlayEvent[] = [];
  let ts = spec.start.getTime();
  for (let i = 0; i <= spec.gaps.length; i++) {
    const d = new Date(ts);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
    out.push({
      timestamp: iso,
      tsMs: ts,
      year: d.getFullYear(),
      month: iso.slice(0, 7),
      day: iso.slice(0, 10),
      hour: d.getHours(),
      weekday: (d.getDay() + 6) % 7,
      title: spec.title?.(i) ?? `Song ${i % 7}`,
      artist: spec.artist?.(i) ?? ["Nova Fjord", "The Paper Lanterns", "Kizo"][i % 3],
      videoId: `v${seq++}`,
      source: "ytm",
      gapSec: i < spec.gaps.length ? (spec.gaps[i] <= 21600 ? spec.gaps[i] : null) : null,
    });
    if (i < spec.gaps.length) ts += spec.gaps[i] * 1000;
  }
  return out;
}

const steady = (start: Date, n: number, gap = 200) => events({ start, gaps: Array(n - 1).fill(gap) });

describe("detectYear", () => {
  it("picks the latest year with enough plays", () => {
    const ev = [...steady(new Date(2025, 2, 1, 12), 120), ...steady(new Date(2026, 4, 1, 12), 60), ...steady(new Date(2026, 8, 1, 12), 60)];
    expect(detectYear(ev)).toBe(2026);
  });

  it("prefers the finished year when the new one has barely started", () => {
    const ev = [
      ...steady(new Date(2026, 2, 1, 12), 100),
      ...steady(new Date(2026, 9, 1, 12), 100),
      ...steady(new Date(2027, 0, 2, 12), 80),
    ];
    expect(detectYear(ev)).toBe(2026);
  });

  it("returns null when no year has enough plays", () => {
    expect(detectYear(steady(new Date(2026, 0, 1, 12), 30))).toBeNull();
    expect(detectYear([])).toBeNull();
  });
});

describe("buildDataset", () => {
  it("throws too-few-plays for a tiny history", () => {
    try {
      buildDataset(steady(new Date(2026, 0, 1, 12), 10), { includeRegularYt: true });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(TakeoutError);
      expect((e as TakeoutError).code).toBe("too-few-plays");
    }
  });

  it("detects skips (< 10 s fast, < 30 s total) and leaves them out of valid plays", () => {
    // 80 normal plays, then 5 fast skips (4 s) and 3 slow skips (20 s)
    const gaps = [...Array(80).fill(200), 4, 4, 4, 4, 4, 20, 20, 20, 200];
    const ev = events({ start: new Date(2026, 3, 1, 12), gaps });
    const { dataset } = buildDataset(ev, { includeRegularYt: true });
    expect(dataset.overview.raw_starts).toBe(ev.length);
    expect(dataset.overview.fast_skips_under_10s).toBe(5);
    expect(dataset.overview.brutal_skips_5s).toBe(5);
    expect(dataset.overview.skips_under_30s).toBe(8);
    expect(dataset.overview.valid_plays).toBe(ev.length - 5);
  });

  it("does not count a quick gap as a skip when the track was nearly over", () => {
    // same 100 s track repeated: inferred duration 100 s, a 95 s gap is a full play
    const gaps = [...Array(70).fill(100), 95, 100];
    const ev = events({ start: new Date(2026, 3, 1, 12), gaps, artist: () => "Nova Fjord", title: () => "Loop" });
    const { dataset } = buildDataset(ev, { includeRegularYt: true });
    expect(dataset.overview.skips_under_30s).toBe(0);
  });

  it("does not invent values", () => {
    const ev = [...steady(new Date(2026, 0, 5, 12), 100), ...steady(new Date(2026, 5, 5, 12), 100)];
    const { dataset, coverage } = buildDataset(ev, { includeRegularYt: true });
    expect(dataset.meta.year).toBe(2026);
    expect(dataset.competitive.listening_age).toBe(LISTENING_AGE_UNKNOWN);
    expect(dataset.overview.fresh_2025_2026_pct).toBe(0);
    expect(dataset.overview.median_release_year).toBe(0);
    // only "Kizo" is in the scene dictionary: 1/3 of plays
    expect(dataset.chronobiology.city_mapped_pct).toBeCloseTo(33.3, 0);
    expect(dataset.sound_cities.map((c) => c.id)).toEqual(["warsaw"]);
    expect(dataset.top_artists.find((a) => a.name === "Nova Fjord")?.primary_genre_en).toBe("");
    // the data ends on 5 June, so the active-day share is over days elapsed until then
    expect(dataset.overview.active_days).toBe(2);
    expect(dataset.overview.active_days_pct_ytd).toBe(Math.round((100 * 2) / 156));
    expect(coverage).toEqual({ firstDate: "2026-01-05", lastDate: "2026-06-05", monthsInYear: 2 });
  });

  it("flags tell the truth about skips and quiz order is seeded, not fixed", () => {
    // Nova Fjord gets skipped sometimes; other artists never
    const gaps: number[] = [];
    for (let i = 0; i < 120; i++) gaps.push(i % 3 === 0 && i % 2 === 0 ? 5 : 200);
    const ev = events({ start: new Date(2026, 3, 1, 12), gaps });
    const { dataset } = buildDataset(ev, { includeRegularYt: true });
    expect(dataset.flags.green_flag_pl).not.toMatch(/nie pękłeś|łeś|łaś/);
    expect(dataset.flags.red_flag_pl).not.toMatch(/łeś|łaś/);
    const quiz = dataset.quiz_top_artist;
    expect(quiz.filter((q) => q.is_winner)).toHaveLength(1);
    expect(quiz.find((q) => q.is_winner)?.name).toBe(dataset.top_artists[0].name);
    const again = buildDataset(ev, { includeRegularYt: true }).dataset.quiz_top_artist;
    expect(again.map((q) => q.name)).toEqual(quiz.map((q) => q.name));
  });

  it("the red flag never counts zero one-play artists", () => {
    // three artists, all played many times: nobody was ghosted
    const { dataset } = buildDataset(steady(new Date(2026, 3, 1, 12), 120), { includeRegularYt: true });
    expect(dataset.overview.one_play_artists).toBe(0);
    expect(dataset.flags.red_flag_en).not.toMatch(/\b0 artists\b/);
    expect(dataset.flags.red_flag_pl).not.toMatch(/\b0 artystów/);
  });

  it("the biggest binge names a track actually played that day by that artist", () => {
    const ev = [
      ...steady(new Date(2026, 1, 1, 12), 60),
      ...events({ start: new Date(2026, 1, 10, 9), gaps: Array(29).fill(200), artist: () => "The Paper Lanterns", title: (i) => (i < 20 ? "Binge Song" : "Other") }),
    ];
    const { dataset } = buildDataset(ev, { includeRegularYt: true });
    expect(dataset.obsessions.biggest_day_binge).toMatchObject({ date: "2026-02-10", artist: "The Paper Lanterns", title: "Binge Song", plays: 30 });
  });
});

describe("shuffleSeeded", () => {
  it("is deterministic and does not always keep the winner in the middle", () => {
    const seeds = ["a", "b", "c", "d", "e", "f", "g", "h"];
    const middle = seeds.filter((s) => shuffleSeeded(["w", "x", "y"], s)[1] === "w").length;
    expect(middle).toBeLessThan(seeds.length);
    expect(shuffleSeeded([1, 2, 3], "seed")).toEqual(shuffleSeeded([1, 2, 3], "seed"));
  });
});

describe("buildDataset with enrichment", () => {
  const info = (over: Partial<ArtistInfo>): ArtistInfo => ({
    key: "nova fjord", name: "Nova Fjord", image: "https://cdn.example/nova.jpg", fans: 10,
    microgenres: [{ id: "uk-garage", pl: "uk garage", en: "uk garage", weight: 1 }],
    scene: "uk_garage_stutter", city: "london", approximate: false, status: "ok", ...over,
  });
  const evs = () => events({ start: new Date(2025, 2, 3, 18), gaps: Array(80).fill(200), artist: () => "Nova Fjord", title: (i) => `Song ${i % 5}` });

  it("takes genre, city and photo from the shared memory for an artist the dictionary does not know", () => {
    const plain = buildDataset(evs(), { includeRegularYt: false }).dataset;
    expect(plain.sound_cities).toEqual([]);
    const ds = buildDataset(evs(), { includeRegularYt: false, artistInfo: new Map([["Nova Fjord", info({})]]) }).dataset;
    expect(ds.sound_cities[0].id).toBe("london");
    expect(ds.top_artists[0].image).toBe("https://cdn.example/nova.jpg");
    expect(ds.top_artists[0].primary_genre_en).toBe("uk garage");
    expect(ds.microgenres[0].label_pl).toBe("uk garage");
  });

  it("lets the shared memory place a dictionary artist too (Malik Montana → Warsaw)", () => {
    const e = events({ start: new Date(2025, 2, 3, 18), gaps: Array(80).fill(200), artist: () => "Malik Montana" });
    const ds = buildDataset(e, { includeRegularYt: false, artistInfo: new Map([["Malik Montana", info({ key: "malik montana", name: "Malik Montana", city: "warsaw", image: "https://cdn.example/malik.jpg" })]]) }).dataset;
    expect(ds.sound_cities[0].id).toBe("warsaw");
    expect(ds.top_artists[0].image).toBe("https://cdn.example/malik.jpg");
  });

  it("gives tracks their cover and release year, and the listening age from 3+ dated tracks", () => {
    const tracks = new Map<string, TrackInfo>();
    for (let s = 0; s < 5; s++) {
      tracks.set(`Nova Fjord\u0000Song ${s}`, { artistKey: "nova fjord", title: `Song ${s}`, album: null, cover: `https://cdn.example/c${s}.jpg`, durationSec: 200, year: 2010 + s, guests: [], status: "ok" });
    }
    const plain = buildDataset(evs(), { includeRegularYt: false }).dataset;
    expect(plain.competitive.listening_age).toBe(LISTENING_AGE_UNKNOWN);
    const ds = buildDataset(evs(), { includeRegularYt: false, tracks }).dataset;
    expect(ds.top_tracks[0].cover).toMatch(/^https:\/\/cdn\.example\/c\d\.jpg$/);
    expect(ds.top_tracks[0].year).toBeGreaterThanOrEqual(2010);
    expect(ds.competitive.listening_age).toBeGreaterThan(LISTENING_AGE_UNKNOWN);
    expect(ds.overview.dated_tracks_count).toBe(5);
  });
});

describe("new cards from the whole history (spec etap 3, batch 1)", () => {
  const base = events({ start: new Date(2026, 2, 1, 18), gaps: Array(80).fill(200) });
  const hist = (day: string, artist: string, o: Partial<HistoryEvent> = {}): HistoryEvent => ({
    tsMs: Date.parse(`${day}T12:00:00Z`),
    year: Number(day.slice(0, 4)),
    month: day.slice(0, 7),
    day,
    artist,
    recordingIntent: 0.5,
    song: `${artist}|s`,
    title: "Fog",
    kind: "play",
    loopCount: 0,
    time: "12:00",
    guests: [],
    channel: "",
    listenedSec: 200,
    durationSec: null,
    ...o,
  });

  it("without history events the fields stay absent (old saved results look the same)", () => {
    const ds = buildDataset(base, { includeRegularYt: true, year: 2026 }).dataset;
    expect(ds.most_loyal).toBeUndefined();
    expect(ds.loop_of_year).toBeUndefined();
    expect(ds.comebacks).toBeUndefined();
    expect(ds.rise).toBeUndefined();
    expect(ds.drop).toBeUndefined();
    expect(ds.first_track).toBeUndefined();
    expect(ds.top_guest).toBeUndefined();
    expect(ds.year_long_track).toBeUndefined();
    expect(ds.long_forms).toBeUndefined();
    expect(ds.searched).toBeUndefined();
  });

  it("first-track takes the artist's rank and plays from the dataset's own ranking", () => {
    const ranked = buildDataset(base, { includeRegularYt: true, year: 2026 }).dataset.top_artists;
    const third = ranked[2];
    const history = [hist("2026-01-02", third.name), hist("2026-01-03", "Someone Else"), hist("2026-01-03", "Someone Else")];
    const ds = buildDataset(base, { includeRegularYt: true, year: 2026, history: { events: history, monthsWithData: { 2026: 2 } } }).dataset;
    expect(ds.first_track).toMatchObject({ artist: third.name, artist_rank: 3, artist_plays: third.plays });
    const unranked = [hist("2026-01-02", "Nobody In The Ranking"), ...history];
    const out = buildDataset(base, { includeRegularYt: true, year: 2026, history: { events: unranked, monthsWithData: { 2026: 2 } } }).dataset;
    expect(out.first_track).toMatchObject({ artist: "Nobody In The Ranking", artist_rank: null });
  });

  it("fills the batch 2 fields, with photos and covers from enrichment", () => {
    const history = [
      hist("2026-01-02", "Kizo", { tsMs: Date.parse("2026-01-02T03:07:00Z"), time: "03:07", guests: ["Gibbs"] }),
      hist("2026-02-02", "Kizo", { kind: "long", channel: "Boiler Room", durationSec: 3600, listenedSec: 3600, song: "Kizo|set", title: "Set" }),
    ];
    const artistInfo = new Map<string, ArtistInfo>([
      ["Kizo", { image: "https://img/kizo.jpg", microgenres: [] } as unknown as ArtistInfo],
      ["Gibbs", { image: "https://img/gibbs.jpg", microgenres: [] } as unknown as ArtistInfo],
    ]);
    const tracks = new Map<string, TrackInfo>([["Kizo\u0000Fog", { cover: "https://img/fog.jpg" } as unknown as TrackInfo]]);
    const searches = [{ artist: "Kizo", tsMs: Date.parse("2026-01-02T03:05:00Z") }];
    const ds = buildDataset(base, { includeRegularYt: true, year: 2026, history: { events: history, monthsWithData: { 2026: 2 }, searches }, artistInfo, tracks }).dataset;
    expect(ds.first_track).toMatchObject({ title: "Fog", artist: "Kizo", date: "2026-01-02", time: "03:07", cover: "https://img/fog.jpg" });
    expect(ds.top_guest).toMatchObject({ guest_plays: 1, guests: [{ name: "Gibbs", plays: 1, image: "https://img/gibbs.jpg", hosts: [{ name: "Kizo", image: "https://img/kizo.jpg", plays: 1 }] }] });
    // every guest spot carries its host's photo, also for a host outside the top three
    expect(ds.top_guest?.guests[0].top_tracks[0]).toMatchObject({ artist: "Kizo", image: "https://img/kizo.jpg" });
    // rank and plays as cards 06/07 have them; an artist outside that ranking has no rank
    const top = ds.top_artists.findIndex((a) => a.name === "Kizo");
    expect(ds.first_track).toMatchObject({ artist_rank: top + 1, artist_plays: ds.top_artists[top].plays });
    expect(ds.year_long_track).toMatchObject({ title: "Fog", months: 1, months_in_year: 2, cover: "https://img/fog.jpg" });
    expect(ds.long_forms).toMatchObject({ count: 1, minutes: 60, items: [{ title: "Set", channel: "Boiler Room", length_min: 60 }] });
    expect(ds.searched).toMatchObject({ count: 1, artists: [{ name: "Kizo", image: "https://img/kizo.jpg", track: "Fog" }] });
  });

  it("fills all five fields for the dataset's year, with photos and covers from enrichment", () => {
    const history = [
      hist("2025-06-01", "Kizo"),
      hist("2026-03-01", "Kizo"),
      hist("2026-03-02", "Kizo", { kind: "loop", loopCount: 4 }),
      ...Array.from({ length: 8 }, () => hist("2026-03-05", "Kizo")), // 10 plays in 2026: enough for a comeback
    ];
    const artistInfo = new Map<string, ArtistInfo>([["Kizo", { image: "https://img/kizo.jpg", microgenres: [] } as unknown as ArtistInfo]]);
    const tracks = new Map<string, TrackInfo>([["Kizo\u0000Fog", { cover: "https://img/fog.jpg" } as unknown as TrackInfo]]);
    const ds = buildDataset(base, { includeRegularYt: true, year: 2026, history: { events: history, monthsWithData: { 2025: 6, 2026: 24 } }, artistInfo, tracks }).dataset;
    expect(ds.most_loyal).toMatchObject({ months_with_data: 30, artists: [{ name: "Kizo", months: 1, plays: 11, image: "https://img/kizo.jpg" }] });
    expect(ds.loop_of_year).toMatchObject({ artist: "Kizo", title: "Fog", extra_plays: 3, cover: "https://img/fog.jpg" });
    expect(ds.comebacks).toMatchObject([{ name: "Kizo", image: "https://img/kizo.jpg", returns: 1, longest_gap_days: 272, longest_gap_return: "2026-03-01", plays: 10, return_dates: ["2026-03-01"] }]);
    expect(ds.rise).toEqual({ previous_year: true, artists: [], months: { prev: 6, now: 24 } });
    expect(ds.drop).toEqual({ previous_year: true, artists: [], months: { prev: 6, now: 24 } });
  });
});
