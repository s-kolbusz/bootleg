import { beforeEach, describe, expect, it } from "vitest";
import { syntheticDataset } from "../__fixtures__/dataset";
import { SLIDE_TITLES } from "../i18n";
import type { WrappedDataset } from "../../types/wrapped";
import { CORE_CARDS, evaluatePool, MIDDLE_CARDS, NEW_CARDS, NO_OVERRIDES, selectCards, setCardOn, STORY_ORDER, type PoolEntry } from "./pool";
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
    expect(MIDDLE_CARDS).toHaveLength(20);
  });

  it("puts the new cards where spec ch. 3 has them", () => {
    expect(MIDDLE_CARDS).toEqual([
      "first-track",
      "minutes",
      "microgenres",
      "cities",
      "eras",
      "long-forms",
      "top-artist",
      "top-artists",
      "top-guest",
      "top-tracks",
      "year-long-track",
      "searched",
      "obsessions",
      "loop-of-year",
      "comebacks",
      "personality",
      "rise",
      "drop",
      "discoveries",
      "most-loyal",
    ]);
  });

  it("evaluates the middle cards in story order", () => {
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

describe("new cards, batch 1", () => {
  const FULL = { prev: 12, now: 12 };
  const loyal = (months: number, monthsWithData = 62) => ({
    months_with_data: monthsWithData,
    artists: [{ name: "A", image: null, months, plays: 500, by_year: [] }],
  });
  const shift = (prev_plays: number, plays: number) => ({
    previous_year: true,
    months: FULL,
    artists: [{ name: "A", image: null, prev_plays, plays, by_month: { prev: Array(12).fill(0), now: Array(12).fill(0) } }],
  });

  it("a dataset saved before them (no fields) has no data and asks for the file again", () => {
    const pool = evaluatePool(data);
    for (const id of NEW_CARDS) expect(entry(pool, id)).toMatchObject({ hasData: false, interest: 0, reason: "new.needsFile" });
  });

  it("most-loyal: 24 months of data needed; interest = months of the #1 / 24", () => {
    data.most_loyal = loyal(T.mostLoyal.topMonths);
    expect(entry(evaluatePool(data), "most-loyal")).toMatchObject({ hasData: true, interest: 1, reason: null });
    data.most_loyal = loyal(T.mostLoyal.topMonths - 1);
    expect(entry(evaluatePool(data), "most-loyal")).toMatchObject({ hasData: true, reason: "most-loyal.low" });
    expect(entry(evaluatePool(data), "most-loyal").interest).toBeLessThan(1);
    data.most_loyal = loyal(48);
    expect(entry(evaluatePool(data), "most-loyal").interest).toBe(2);
    data.most_loyal = loyal(20, T.mostLoyal.minMonthsWithData - 1);
    expect(entry(evaluatePool(data), "most-loyal")).toMatchObject({ hasData: false, reason: "most-loyal.none" });
    data.most_loyal = { months_with_data: 62, artists: [] };
    expect(entry(evaluatePool(data), "most-loyal").hasData).toBe(false);
  });

  it("loop-of-year: any run of 3; interest = extra repeats / 5", () => {
    const loop = (extra_plays: number) => ({ title: "S", artist: "A", cover: null, extra_plays, loop_days: 2, best_day: "2026-02-01", best_day_extra: 2, loop_dates: ["2026-02-01", "2026-03-14"] });
    data.loop_of_year = loop(T.loopOfYear.extraRepeats);
    expect(entry(evaluatePool(data), "loop-of-year")).toMatchObject({ hasData: true, interest: 1, reason: null });
    data.loop_of_year = loop(T.loopOfYear.extraRepeats - 1);
    expect(entry(evaluatePool(data), "loop-of-year")).toMatchObject({ hasData: true, interest: 0.8, reason: "loop-of-year.low" });
    data.loop_of_year = loop(10);
    expect(entry(evaluatePool(data), "loop-of-year").interest).toBe(2);
    data.loop_of_year = null;
    expect(entry(evaluatePool(data), "loop-of-year")).toMatchObject({ hasData: false, reason: "loop-of-year.none" });
  });

  it("comebacks: one return is data; interest = returns of the top artist / 3", () => {
    const cb = (returns: number) => [{ name: "A", image: null, returns, longest_gap_days: 30, longest_gap_return: "2026-04-01", plays: 40, return_dates: ["2026-02-01", "2026-05-03"] }];
    data.comebacks = cb(T.comebacks.returns);
    expect(entry(evaluatePool(data), "comebacks")).toMatchObject({ hasData: true, interest: 1, reason: null });
    data.comebacks = cb(T.comebacks.returns - 1);
    expect(entry(evaluatePool(data), "comebacks")).toMatchObject({ hasData: true, reason: "comebacks.low" });
    data.comebacks = cb(6);
    expect(entry(evaluatePool(data), "comebacks").interest).toBe(2);
    // the card leads with the longest break; interest counts the artist with the most returns among those shown
    data.comebacks = [...cb(1), ...cb(6)];
    expect(entry(evaluatePool(data), "comebacks").interest).toBe(2);
    data.comebacks = [];
    expect(entry(evaluatePool(data), "comebacks")).toMatchObject({ hasData: false, reason: "comebacks.none" });
  });

  it("rise and drop: no data unless both years have data in 10+ months", () => {
    for (const id of ["rise", "drop"] as const) {
      const ok = shift(100, 30);
      if (id === "rise") Object.assign(ok.artists[0], { prev_plays: 100, plays: 400 });
      data[id] = { ...ok, months: { prev: T.yearShift.minMonths, now: T.yearShift.minMonths } };
      expect(entry(evaluatePool(data), id)).toMatchObject({ hasData: true, reason: null });
      data[id] = { ...ok, months: { prev: T.yearShift.minMonths - 1, now: 12 } };
      expect(entry(evaluatePool(data), id)).toMatchObject({ hasData: false, reason: `${id}.partial` });
      data[id] = { ...ok, months: { prev: 12, now: T.yearShift.minMonths - 1 } };
      expect(entry(evaluatePool(data), id)).toMatchObject({ hasData: false, reason: `${id}.partial` });
    }
  });

  it("rise: interest 1 at +200 plays and 2x; the smaller ratio decides", () => {
    data.rise = shift(200, 400);
    expect(entry(evaluatePool(data), "rise")).toMatchObject({ hasData: true, interest: 1, reason: null });
    data.rise = shift(100, 300); // +200 but 3x: gain decides
    expect(entry(evaluatePool(data), "rise").interest).toBe(1);
    data.rise = shift(300, 499); // +199
    expect(entry(evaluatePool(data), "rise")).toMatchObject({ hasData: true, reason: "rise.low" });
    data.rise = shift(130, 772); // spec control: 5.9x, +642
    expect(entry(evaluatePool(data), "rise").interest).toBeCloseTo(772 / 130 / 2, 2);
    data.rise = { previous_year: true, artists: [], months: FULL };
    expect(entry(evaluatePool(data), "rise")).toMatchObject({ hasData: false, reason: "rise.none" });
    data.rise = { previous_year: false, artists: [], months: { prev: 0, now: 12 } };
    expect(entry(evaluatePool(data), "rise")).toMatchObject({ hasData: false, reason: "rise.noPrevYear" });
  });

  it("drop: interest 1 at -70% and -40 plays; the smaller ratio decides", () => {
    data.drop = shift(100, 30);
    expect(entry(evaluatePool(data), "drop")).toMatchObject({ hasData: true, interest: 1, reason: null });
    data.drop = shift(50, 16); // -68%
    expect(entry(evaluatePool(data), "drop")).toMatchObject({ hasData: true, reason: "drop.low" });
    data.drop = shift(80, 10); // spec control: D.REAL
    expect(entry(evaluatePool(data), "drop").interest).toBeGreaterThanOrEqual(1);
    data.drop = shift(254, 176); // spec control: PRO8L3M does not pass
    expect(entry(evaluatePool(data), "drop").interest).toBeLessThan(1);
    data.drop = { previous_year: false, artists: [], months: { prev: 0, now: 12 } };
    expect(entry(evaluatePool(data), "drop")).toMatchObject({ hasData: false, reason: "drop.noPrevYear" });
  });
});

describe("new cards, batch 2", () => {
  const BATCH2 = ["first-track", "top-guest", "year-long-track", "long-forms", "searched"];
  const first = (o: Partial<NonNullable<WrappedDataset["first_track"]>> = {}): NonNullable<WrappedDataset["first_track"]> => ({
    title: "Fog",
    artist: "Kizo",
    cover: null,
    date: "2026-01-01",
    time: "03:07",
    later_plays: 0,
    last_play: "2026-01-01",
    by_month: Array(12).fill(0),
    artist_plays: 1,
    artist_rank: 300,
    first_day: [],
    first_day_plays: 1,
    ...o,
  });
  const guest = (plays: number) => ({ name: "Gibbs", image: null, plays, tracks: 2, hosts: [], host_count: 0, top_tracks: [], own_plays: 0 });
  const song = (months: number, months_in_year: number): NonNullable<WrappedDataset["year_long_track"]> => ({
    title: "Fog",
    artist: "Kizo",
    cover: null,
    months,
    plays: 40,
    by_month: Array(12).fill(0),
    months_in_year,
    first_play: "2026-01-01",
    last_play: "2026-12-01",
    longest_streak: months,
    runners: [],
  });
  const long = (count: number): NonNullable<WrappedDataset["long_forms"]> => ({ count, distinct: count, minutes: count * 60, items: [], top_channel: null, by_month: Array(12).fill(0) });
  const searched = (count: number): NonNullable<WrappedDataset["searched"]> => ({ count, distinct_artists: 1, artists: [], by_month: Array(12).fill(0), busiest_day: null });

  it("are part of NEW_CARDS; a dataset without their fields asks for the file again", () => {
    for (const id of BATCH2) {
      expect(NEW_CARDS as readonly string[]).toContain(id);
      expect(entry(evaluatePool(data), id)).toEqual({ id, hasData: false, interest: 0, reason: "new.needsFile" });
    }
  });

  it("first-track: a play in the first days is data; interest 1 at 5 more plays or an artist in the top 20", () => {
    data.first_track = null;
    expect(entry(evaluatePool(data), "first-track")).toMatchObject({ hasData: false, reason: "first-track.none" });
    data.first_track = first({ later_plays: T.firstTrack.laterPlays - 1 });
    expect(entry(evaluatePool(data), "first-track")).toMatchObject({ hasData: true, interest: 0.8, reason: "first-track.low" });
    data.first_track = first({ later_plays: T.firstTrack.laterPlays });
    expect(entry(evaluatePool(data), "first-track")).toMatchObject({ interest: 1, reason: null });
    data.first_track = first({ later_plays: 15 });
    expect(entry(evaluatePool(data), "first-track").interest).toBe(3);
    // one play only, but the artist is exactly #20: at the threshold; #21 is not
    data.first_track = first({ artist_rank: T.firstTrack.artistTopRank });
    expect(entry(evaluatePool(data), "first-track")).toMatchObject({ interest: 1, reason: null });
    data.first_track = first({ artist_rank: T.firstTrack.artistTopRank + 1 });
    expect(entry(evaluatePool(data), "first-track")).toMatchObject({ interest: 0, reason: "first-track.low" });
    // no rank (the artist is outside the dataset's ranking): only the plays count
    data.first_track = first({ artist_rank: null, later_plays: 0 });
    expect(entry(evaluatePool(data), "first-track")).toMatchObject({ hasData: true, interest: 0 });
    // a higher rank grows it linearly: #1 is 20 places above the threshold
    data.first_track = first({ artist_rank: 1 });
    expect(entry(evaluatePool(data), "first-track").interest).toBe(1.95);
  });

  it("top-guest: 10 plays with a guest needed; interest = plays of the #1 guest / 20", () => {
    data.top_guest = { guest_plays: T.topGuest.minGuestPlays - 1, guest_share_pct: 1, guests: [guest(9)] };
    expect(entry(evaluatePool(data), "top-guest")).toMatchObject({ hasData: false, reason: "top-guest.none" });
    data.top_guest = { guest_plays: T.topGuest.minGuestPlays, guest_share_pct: 1, guests: [guest(10)] };
    expect(entry(evaluatePool(data), "top-guest")).toMatchObject({ hasData: true, interest: 0.5, reason: "top-guest.low" });
    data.top_guest = { guest_plays: 60, guest_share_pct: 5, guests: [guest(T.topGuest.guestPlays)] };
    expect(entry(evaluatePool(data), "top-guest")).toMatchObject({ interest: 1, reason: null });
    data.top_guest = { guest_plays: 60, guest_share_pct: 5, guests: [guest(50)] };
    expect(entry(evaluatePool(data), "top-guest").interest).toBe(2.5);
    data.top_guest = { guest_plays: 0, guest_share_pct: 0, guests: [] };
    expect(entry(evaluatePool(data), "top-guest").hasData).toBe(false);
  });

  it("year-long-track: 6 months of plays in the year needed; interest = months of the song / 8", () => {
    data.year_long_track = null;
    expect(entry(evaluatePool(data), "year-long-track")).toMatchObject({ hasData: false, reason: "year-long-track.none" });
    data.year_long_track = song(5, T.yearLongTrack.minMonthsInYear - 1);
    expect(entry(evaluatePool(data), "year-long-track")).toMatchObject({ hasData: false, reason: "year-long-track.none" });
    // a full year, but the top song is in 5 months only: the top-up rule must not show "stayed all year"
    data.year_long_track = song(T.yearLongTrack.minMonths - 1, 12);
    expect(entry(evaluatePool(data), "year-long-track")).toMatchObject({ hasData: false, interest: 0, reason: "year-long-track.none" });
    data.year_long_track = song(6, T.yearLongTrack.minMonthsInYear);
    expect(entry(evaluatePool(data), "year-long-track")).toMatchObject({ hasData: true, interest: 0.75, reason: "year-long-track.low" });
    data.year_long_track = song(T.yearLongTrack.months, 12);
    expect(entry(evaluatePool(data), "year-long-track")).toMatchObject({ interest: 1, reason: null });
    data.year_long_track = song(12, 12);
    expect(entry(evaluatePool(data), "year-long-track").interest).toBe(1.5);
  });

  it("long-forms: 3 long entries needed; interest = entries / 10", () => {
    data.long_forms = long(T.longForms.minEvents - 1);
    expect(entry(evaluatePool(data), "long-forms")).toMatchObject({ hasData: false, reason: "long-forms.none" });
    data.long_forms = long(T.longForms.minEvents);
    expect(entry(evaluatePool(data), "long-forms")).toMatchObject({ hasData: true, interest: 0.3, reason: "long-forms.low" });
    data.long_forms = long(T.longForms.events);
    expect(entry(evaluatePool(data), "long-forms")).toMatchObject({ interest: 1, reason: null });
    data.long_forms = long(25);
    expect(entry(evaluatePool(data), "long-forms").interest).toBe(2.5);
  });

  it("searched: 5 confirmed searches needed; interest = searches / 20", () => {
    data.searched = searched(T.searched.minSearches - 1);
    expect(entry(evaluatePool(data), "searched")).toMatchObject({ hasData: false, reason: "searched.none" });
    data.searched = searched(T.searched.minSearches);
    expect(entry(evaluatePool(data), "searched")).toMatchObject({ hasData: true, interest: 0.25, reason: "searched.low" });
    data.searched = searched(T.searched.searches);
    expect(entry(evaluatePool(data), "searched")).toMatchObject({ interest: 1, reason: null });
    data.searched = searched(30);
    expect(entry(evaluatePool(data), "searched").interest).toBe(1.5);
  });

  it("every reason has a text in both languages", async () => {
    const { en } = await import("../../i18n/en");
    const { pl } = await import("../../i18n/pl");
    for (const id of BATCH2) {
      for (const kind of ["none", "low"]) {
        expect(en.customize.cardReasons[`${id}.${kind}`], `${id}.${kind} en`).toBeTruthy();
        expect(pl.customize.cardReasons[`${id}.${kind}`], `${id}.${kind} pl`).toBeTruthy();
      }
      expect(en.slideTitles[id]).toBeTruthy();
      expect(pl.slideTitles[id]).toBeTruthy();
    }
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
