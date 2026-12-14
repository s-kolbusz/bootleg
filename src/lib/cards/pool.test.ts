import { beforeEach, describe, expect, it } from "vitest";
import { syntheticDataset } from "../__fixtures__/dataset";
import { SLIDE_TITLES } from "../i18n";
import type { WrappedDataset } from "../../types/wrapped";
import { CORE_CARDS, evaluatePool, MIDDLE_CARDS, NO_OVERRIDES, selectCards, setCardOn, STORY_ORDER, type PoolEntry } from "./pool";
import { T } from "./thresholds";

let data: WrappedDataset;
beforeEach(() => {
  data = syntheticDataset();
});

const entry = (pool: PoolEntry[], id: string) => pool.find((e) => e.id === id)!;
/** A pool where every card has data and the given interest. */
const fakePool = (interest: Record<string, number>, hasData: Record<string, boolean> = {}): PoolEntry[] =>
  MIDDLE_CARDS.map((id) => ({ id, hasData: hasData[id] ?? true, interest: interest[id] ?? 0, reason: (interest[id] ?? 0) >= 1 ? null : `${id}.low` }));

describe("story order", () => {
  it("keeps the ids and order of SLIDE_TITLES, intro first and summary last", () => {
    expect(STORY_ORDER).toEqual(SLIDE_TITLES.map((s) => s.id));
    expect(STORY_ORDER[0]).toBe("intro");
    expect(STORY_ORDER[STORY_ORDER.length - 1]).toBe("summary");
    expect(MIDDLE_CARDS).toHaveLength(10);
  });

  it("evaluates the 10 middle cards in story order", () => {
    expect(evaluatePool(data).map((e) => e.id)).toEqual(MIDDLE_CARDS);
  });
});

describe("thresholds", () => {
  it("microgenres: interest 1 exactly at the coverage threshold, no data at 0%", () => {
    data.overview.tagged_plays_pct = T.microgenres.coveragePct;
    expect(entry(evaluatePool(data), "microgenres")).toMatchObject({ hasData: true, interest: 1, reason: null });
    data.overview.tagged_plays_pct = T.microgenres.coveragePct / 2;
    expect(entry(evaluatePool(data), "microgenres")).toMatchObject({ hasData: true, interest: 0.5, reason: "microgenres.low" });
    data.overview.tagged_plays_pct = 0;
    expect(entry(evaluatePool(data), "microgenres")).toMatchObject({ hasData: false, interest: 0, reason: "microgenres.none" });
  });

  it("interest grows linearly above the threshold", () => {
    data.chronobiology.city_mapped_pct = T.cities.coveragePct * 2;
    expect(entry(evaluatePool(data), "cities").interest).toBe(2);
    data.chronobiology.city_mapped_pct = 0;
    expect(entry(evaluatePool(data), "cities")).toMatchObject({ hasData: false, reason: "cities.none" });
  });

  it("eras: needs two seasons with plays; interest from dated top tracks", () => {
    data.overview.dated_tracks_count = T.eras.datedTracks;
    expect(entry(evaluatePool(data), "eras")).toMatchObject({ hasData: true, interest: 1 });
    data.overview.dated_tracks_count = 0;
    expect(entry(evaluatePool(data), "eras")).toMatchObject({ hasData: true, interest: 0, reason: "eras.low" });
    data.eras = data.eras.map((e, i) => (i === 0 ? e : { ...e, plays: 0 }));
    expect(entry(evaluatePool(data), "eras")).toMatchObject({ hasData: false, reason: "eras.none" });
  });

  it("obsessions: one session and no peak day leaves an empty line, so no data (review)", () => {
    data.obsessions.longest_sessions = [{ date: "2026-03-01", end_date: "2026-03-01", start_time: "10:00", end_time: "14:00", hours: 4, tracks: 60, top_artists: [] }];
    data.obsessions.peak_day = { ...data.obsessions.peak_day, date: "", plays: 0 };
    expect(entry(evaluatePool(data), "obsessions").hasData).toBe(false);
  });

  it("obsessions: interest from the longest session in hours", () => {
    data.obsessions.longest_sessions = [{ date: "2026-03-01", end_date: "2026-03-01", start_time: "10:00", end_time: "14:00", hours: T.obsessions.sessionHours * 2, tracks: 60, top_artists: [] }];
    expect(entry(evaluatePool(data), "obsessions")).toMatchObject({ hasData: true, interest: 2 });
    data.obsessions.longest_sessions = [];
    data.obsessions.peak_day = { ...data.obsessions.peak_day, plays: 0, minutes: 0, hours: 0 };
    expect(entry(evaluatePool(data), "obsessions")).toMatchObject({ hasData: false, reason: "obsessions.none" });
  });

  it("personality: interest from valid plays; no data without an archetype", () => {
    data.overview.valid_plays = T.personality.validPlays;
    expect(entry(evaluatePool(data), "personality")).toMatchObject({ hasData: true, interest: 1 });
    data.listening_personality = { ...data.listening_personality, pl: { title: "", tagline: "" }, en: { title: "", tagline: "" } };
    expect(entry(evaluatePool(data), "personality")).toMatchObject({ hasData: false, reason: "personality.none" });
  });

  it("discoveries: needs a breakthrough artist; the first year on record stays below the threshold", () => {
    const b = data.breakthrough_artists[0] ?? data.top_artists[0];
    data.breakthrough_artists = [b, b, b];
    data.multi_year = [
      { year: 2025, valid_plays: 400, skips: 0, hours: 20, unique_artists: 10 },
      { year: 2026, valid_plays: 400, skips: 0, hours: 20, unique_artists: 10 },
    ];
    expect(entry(evaluatePool(data), "discoveries")).toMatchObject({ hasData: true, interest: 1 });
    data.multi_year = [{ year: 2026, valid_plays: 400, skips: 0, hours: 20, unique_artists: 10 }];
    expect(entry(evaluatePool(data), "discoveries")).toMatchObject({ hasData: true, reason: "discoveries.firstYear" });
    expect(entry(evaluatePool(data), "discoveries").interest).toBeLessThan(1);
    data.breakthrough_artists = [];
    expect(entry(evaluatePool(data), "discoveries")).toMatchObject({ hasData: false, reason: "discoveries.none" });
  });
});

describe("core cards", () => {
  it("have interest exactly 1 whenever they have data", () => {
    const pool = evaluatePool(data);
    for (const id of CORE_CARDS) expect(entry(pool, id)).toMatchObject({ hasData: true, interest: 1, reason: null });
  });

  it("have no data below their minimum list length", () => {
    data.top_artists = data.top_artists.slice(0, 4);
    data.top_tracks = data.top_tracks.slice(0, 4);
    const pool = evaluatePool(data);
    expect(entry(pool, "top-artist").hasData).toBe(true);
    expect(entry(pool, "top-artists")).toMatchObject({ hasData: false, interest: 0, reason: "top-artists.none" });
    expect(entry(pool, "top-tracks")).toMatchObject({ hasData: false, reason: "top-tracks.none" });
    data.top_artists = data.top_artists.slice(0, 2);
    data.overview.listened_minutes = 0;
    const p2 = evaluatePool(data);
    expect(entry(p2, "top-artist").hasData).toBe(false);
    expect(entry(p2, "minutes").hasData).toBe(false);
  });
});

describe("selectCards", () => {
  it("shows cards at or above the threshold, in story order between intro and summary", () => {
    const pool = fakePool({ discoveries: 3, minutes: 1, "top-artist": 1, "top-artists": 1, "top-tracks": 1, microgenres: 0.99 });
    expect(selectCards(pool, NO_OVERRIDES)).toEqual(["intro", "minutes", "top-artist", "top-artists", "top-tracks", "discoveries", "summary"]);
  });

  it("tops up to 5 middle cards with the most interesting cards that have data", () => {
    const pool = fakePool({ minutes: 1, cities: 0.2, eras: 0.9, obsessions: 0.5, personality: 0.95, microgenres: 0.7 }, { personality: false });
    // personality has the highest interest but no data: never a top-up candidate
    expect(selectCards(pool, NO_OVERRIDES)).toEqual(["intro", "minutes", "microgenres", "cities", "eras", "obsessions", "summary"]);
  });

  it("stops the top-up when no card with data is left", () => {
    const hasData = Object.fromEntries(MIDDLE_CARDS.map((id) => [id, id === "minutes" || id === "cities"]));
    const pool = fakePool({ minutes: 1, cities: 0.1 }, hasData);
    expect(selectCards(pool, NO_OVERRIDES)).toEqual(["intro", "minutes", "cities", "summary"]);
  });

  it("includes a skipped card and excludes a shown one", () => {
    const pool = fakePool({ minutes: 1, "top-artist": 1, "top-artists": 1, "top-tracks": 1, obsessions: 1, eras: 0.1 });
    expect(selectCards(pool, { include: ["eras"], exclude: ["minutes"] })).toEqual([
      "intro",
      "eras",
      "top-artist",
      "top-artists",
      "top-tracks",
      "obsessions",
      "summary",
    ]);
  });

  it("can go below 5 and down to zero middle cards by hand", () => {
    const pool = fakePool({ minutes: 1, "top-artist": 1, "top-artists": 1, "top-tracks": 1, obsessions: 1 });
    expect(selectCards(pool, { include: [], exclude: ["minutes", "obsessions"] })).toEqual(["intro", "top-artist", "top-artists", "top-tracks", "summary"]);
    expect(selectCards(pool, { include: [], exclude: [...MIDDLE_CARDS] })).toEqual(["intro", "summary"]);
  });

  it("does not top up again to replace cards the listener switched off", () => {
    const pool = fakePool({ minutes: 1, "top-artist": 1, "top-artists": 1, "top-tracks": 1, obsessions: 1, eras: 0.9 });
    expect(selectCards(pool, { include: [], exclude: ["minutes"] })).not.toContain("eras");
  });

  it("ignores an include for a card with no data this year", () => {
    const pool = fakePool({ minutes: 1, "top-artist": 1, "top-artists": 1, "top-tracks": 1, obsessions: 1 }, { cities: false });
    expect(selectCards(pool, { include: ["cities"], exclude: [] })).not.toContain("cities");
  });

  it("ignores unknown ids and never duplicates intro or summary", () => {
    const pool = fakePool({ minutes: 1, "top-artist": 1, "top-artists": 1, "top-tracks": 1, obsessions: 1 });
    expect(selectCards(pool, { include: ["intro", "summary", "nope"], exclude: ["intro", "summary"] })).toEqual([
      "intro",
      "minutes",
      "top-artist",
      "top-artists",
      "top-tracks",
      "obsessions",
      "summary",
    ]);
  });

  it("works on a real dataset with no overrides", () => {
    const shown = selectCards(evaluatePool(data), NO_OVERRIDES);
    expect(shown[0]).toBe("intro");
    expect(shown[shown.length - 1]).toBe("summary");
    expect(shown.length - 2).toBeGreaterThanOrEqual(T.minMiddleCards);
  });
});

describe("setCardOn", () => {
  it("records only what differs from the automatic choice", () => {
    let o = setCardOn(NO_OVERRIDES, "eras", true, false);
    expect(o).toEqual({ include: ["eras"], exclude: [] });
    o = setCardOn(o, "minutes", false, true);
    expect(o).toEqual({ include: ["eras"], exclude: ["minutes"] });
    o = setCardOn(o, "eras", false, false);
    o = setCardOn(o, "minutes", true, true);
    expect(o).toEqual({ include: [], exclude: [] });
  });
});
