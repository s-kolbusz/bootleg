import { describe, expect, it } from "vitest";
import type { RawBlock } from "../takeout/history";
import { extract } from "../extract/extract";
import { computeHistoryCards, historyCardsFromExtract, historyEventsOf, type HistoryEvent } from "./history";
import { T } from "./thresholds";

const p2 = (n: number) => String(n).padStart(2, "0");
let seq = 0;
/** One synthetic event on a local day (noon), plays unless told otherwise. */
function ev(day: string, artist: string, o: Partial<HistoryEvent> = {}): HistoryEvent {
  const [y, m] = day.split("-").map(Number);
  return {
    tsMs: Date.parse(`${day}T12:00:00Z`) + seq++,
    year: y,
    month: `${y}-${p2(m)}`,
    day,
    artist,
    recordingIntent: 0.5,
    song: `${artist}|song`,
    title: "Song",
    kind: "play",
    loopCount: 0,
    time: "12:00",
    guests: [],
    channel: `${artist} - Topic`,
    listenedSec: 200,
    durationSec: null,
    ...o,
  };
}
const times = (n: number, f: (i: number) => HistoryEvent) => Array.from({ length: n }, (_, i) => f(i));
/** `plays` plays of `artist` spread over the given months ("YYYY-MM"), at least `per` per month while they last. */
function monthly(artist: string, months: string[], plays: number): HistoryEvent[] {
  const out: HistoryEvent[] = [];
  for (let i = 0; i < plays; i++) out.push(ev(`${months[i % months.length]}-${p2(1 + Math.floor(i / months.length) % 28)}`, artist));
  return out;
}
const monthList = (from: [number, number], count: number) =>
  Array.from({ length: count }, (_, i) => {
    const m = from[1] - 1 + i;
    return `${from[0] + Math.floor(m / 12)}-${p2((m % 12) + 1)}`;
  });

describe("most-loyal", () => {
  it("control fixture (spec ch. 6 shape): order by months with 3+ plays, then plays", () => {
    const months62 = monthList([2021, 11], 62); // Nov 2021 .. Dec 2026
    const events = [
      // #1: 48 of 62 months, 853 plays
      ...monthly("Artist A", months62.slice(0, 48), 853),
      // #2: 46 months, 599 plays
      ...monthly("Artist B", months62.slice(10, 56), 599),
      // #3: 30 months, 500 plays
      ...monthly("Artist C", months62.slice(30, 60), 500),
      // more plays than #3 but in only 12 months: ranked below
      ...monthly("Artist D", months62.slice(0, 12), 900),
      // two plays a month never count a month
      ...monthly("Artist E", months62, 124),
    ];
    const r = computeHistoryCards(events, 2026, { 2026: 62 });
    expect(r.most_loyal.months_with_data).toBe(62);
    expect(r.most_loyal.artists.map((a) => [a.name, a.months, a.plays])).toEqual([
      ["Artist A", 48, 853],
      ["Artist B", 46, 599],
      ["Artist C", 30, 500],
      ["Artist D", 12, 900],
    ]);
    const byYear = r.most_loyal.artists[0].by_year;
    expect(byYear.map((y) => y.year)).toEqual([2021, 2022, 2023, 2024, 2025, 2026]);
    expect(byYear.reduce((s, y) => s + y.plays, 0)).toBe(853);
  });

  it("ties on months are broken by total plays; skips never count", () => {
    const ms = monthList([2025, 1], 3);
    const events = [
      ...monthly("Low", ms, 9),
      ...monthly("High", ms, 12),
      ...times(30, (i) => ev(`2025-01-${p2(1 + (i % 28))}`, "Skipper", { kind: "skip" })),
    ];
    const r = computeHistoryCards(events, 2025, { 2025: 3 });
    expect(r.most_loyal.artists.map((a) => a.name)).toEqual(["High", "Low"]);
  });

  it("counts loop and long plays, one each", () => {
    const events = [ev("2025-01-02", "X", { kind: "loop", loopCount: 4 }), ev("2025-01-03", "X", { kind: "long" }), ev("2025-01-04", "X")];
    const r = computeHistoryCards(events, 2025, { 2025: 1 });
    expect(r.most_loyal.artists[0]).toMatchObject({ name: "X", months: 1, plays: 3 });
  });
});

describe("loop-of-year", () => {
  it("sums extra repeats (loopCount - 1) per track over the year, with loop days and the best day", () => {
    const events = [
      ev("2026-02-01", "Kizo", { kind: "loop", loopCount: 3, song: "kizo|a", title: "Anthem" }),
      ev("2026-02-01", "Kizo", { kind: "loop", loopCount: 4, song: "kizo|a", title: "Anthem" }),
      ev("2026-03-05", "Kizo", { kind: "loop", loopCount: 3, song: "kizo|a", title: "Anthem" }),
      // one run of 8 in a single day: the one-day record, but fewer in the year
      ev("2026-04-01", "Moss", { kind: "loop", loopCount: 6, song: "moss|b", title: "Fog" }),
      // last year does not count
      ev("2025-12-31", "Moss", { kind: "loop", loopCount: 8, song: "moss|b", title: "Fog" }),
    ];
    const r = computeHistoryCards(events, 2026, { 2026: 12 });
    expect(r.loop_of_year).toMatchObject({ title: "Anthem", artist: "Kizo", extra_plays: 2 + 3 + 2, loop_days: 2, best_day: "2026-02-01", best_day_extra: 5 });
    expect(r.loop_of_year?.loop_dates).toEqual(["2026-02-01", "2026-03-05"]);
  });

  it("is null without a run of 3 in a row in the year", () => {
    expect(computeHistoryCards([ev("2026-01-01", "A")], 2026, { 2026: 1 }).loop_of_year).toBeNull();
  });
});

describe("comebacks", () => {
  it("a return ends at least 7 days without a play (day difference 8+), on a day with an intended recording", () => {
    const events = [
      ev("2025-12-20", "Back"),
      ev("2026-01-05", "Back"), // 15 days without a play: return
      ev("2026-01-06", "Back"),
      ev("2026-01-12", "Back"), // 5 days without: not a return
      ev("2026-03-01", "Back"), // 47 days without: return, the longest
      ev("2026-03-09", "Back"), // exactly 7 days without (8 apart): return
      ev("2026-03-16", "Back"), // 6 days without (7 apart): not a return
      ...Array.from({ length: 4 }, () => ev("2026-01-06", "Back")), // up to 10 plays in the year
      // the return day has only recordings with intent 0: not a return, but it still ends the break
      ev("2026-01-01", "Fluke"),
      ev("2026-02-01", "Fluke", { recordingIntent: 0 }),
      ev("2026-02-10", "Fluke"), // 8 days after the zero-intent day: return
      ...Array.from({ length: 7 }, () => ev("2026-02-10", "Fluke")),
      // the first play ever is not a return
      ev("2026-05-01", "New"),
      // a skip does not end a break
      ev("2026-01-01", "Skippy"),
      ev("2026-01-05", "Skippy", { kind: "skip" }),
      ev("2026-01-09", "Skippy"),
      ...Array.from({ length: 8 }, () => ev("2026-01-09", "Skippy")),
    ];
    const r = computeHistoryCards(events, 2026, { 2026: 12 });
    expect(r.comebacks).toEqual([
      { name: "Back", image: null, returns: 3, longest_gap_days: 47, longest_gap_return: "2026-03-01", plays: 10, return_dates: ["2026-01-05", "2026-03-01", "2026-03-09"], return_day_plays: 1, return_track: "Song" },
      { name: "Fluke", image: null, returns: 1, longest_gap_days: 8, longest_gap_return: "2026-02-10", plays: 10, return_dates: ["2026-02-10"], return_day_plays: 8, return_track: "Song" },
      { name: "Skippy", image: null, returns: 1, longest_gap_days: 7, longest_gap_return: "2026-01-09", plays: 10, return_dates: ["2026-01-09"], return_day_plays: 9, return_track: "Song" },
    ]);
  });

  it("needs at least 10 plays of the artist in the year (one play after a long break is not a comeback)", () => {
    const pad = (day: string, artist: string, n: number) => Array.from({ length: n }, () => ev(day, artist));
    const events = [
      ev("2021-01-01", "OnePlay"),
      ev("2026-11-17", "OnePlay"), // 5 years away, one play: not a comeback
      ev("2026-01-01", "Real"),
      ...pad("2026-06-01", "Real", 9), // 10 plays in the year
    ];
    expect(computeHistoryCards(events, 2026, { 2026: 12 }).comebacks.map((a) => a.name)).toEqual(["Real"]);
  });

  it("ranks by the longest break first, then by returns (regularity is card 11's)", () => {
    const events = [
      // many short returns
      ...["2026-01-01", "2026-01-10", "2026-01-19", "2026-01-28", "2026-02-06"].map((d) => ev(d, "Regular")),
      // one long break
      ev("2026-01-01", "Ghost"),
      ev("2026-06-01", "Ghost"),
      // same break as Ghost, more returns: before Ghost
      ev("2026-01-01", "Twice"),
      ev("2026-06-01", "Twice"),
      ev("2026-06-20", "Twice"),
      // 10 plays each in the year
      ...Array.from({ length: 5 }, () => ev("2026-01-01", "Regular")),
      ...Array.from({ length: 8 }, () => ev("2026-01-01", "Ghost")),
      ...Array.from({ length: 7 }, () => ev("2026-01-01", "Twice")),
    ];
    expect(computeHistoryCards(events, 2026, { 2026: 12 }).comebacks.map((a) => a.name)).toEqual(["Twice", "Ghost", "Regular"]);
  });
});

describe("rise and drop", () => {
  const year = (y: number, artist: string, n: number) => times(n, (i) => ev(`${y}-${p2(1 + (i % 12))}-${p2(1 + (i % 28))}`, artist));

  it("rise: known last year (20+ plays), ranked by the smaller of gain / 200 and factor / 2", () => {
    const events = [...year(2025, "Riser", 130), ...year(2026, "Riser", 772), ...year(2025, "Small", 19), ...year(2026, "Small", 600), ...year(2025, "Mild", 100), ...year(2026, "Mild", 150)];
    const r = computeHistoryCards(events, 2026, { 2026: 24 });
    expect(r.rise.previous_year).toBe(true);
    expect(r.rise.artists.map((a) => [a.name, a.prev_plays, a.plays])).toEqual([
      ["Riser", 130, 772],
      ["Mild", 100, 150],
    ]);
  });

  it("drop: 50+ plays last year, ranked by the smaller of fall % / 70 and fall / 40", () => {
    const events = [...year(2025, "Gone", 80), ...year(2026, "Gone", 10), ...year(2025, "Slow", 254), ...year(2026, "Slow", 176), ...year(2025, "Tiny", 49)];
    const r = computeHistoryCards(events, 2026, { 2026: 24 });
    expect(r.drop.artists.map((a) => [a.name, a.prev_plays, a.plays])).toEqual([
      ["Gone", 80, 10],
      ["Slow", 254, 176],
    ]);
  });

  it("each candidate has its plays per month, last year and this year", () => {
    const events = [ev("2025-03-10", "M"), ...times(25, () => ev("2025-11-02", "M")), ...times(300, () => ev("2026-07-01", "M")), ev("2026-12-31", "M")];
    const m = computeHistoryCards(events, 2026, { 2026: 24 }).rise.artists[0];
    expect(m.by_month.prev).toEqual([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 25, 0]);
    expect(m.by_month.now).toEqual([0, 0, 0, 0, 0, 0, 300, 0, 0, 0, 0, 1]);
  });

  it("reports the months with data in both years, for the partial-year check", () => {
    const r = computeHistoryCards(year(2026, "Only", 100), 2026, { 2025: 4, 2026: 11 });
    expect(r.rise.months).toEqual({ prev: 4, now: 11 });
    expect(r.drop.months).toEqual({ prev: 4, now: 11 });
  });

  it("no previous year: flagged, no candidates", () => {
    const r = computeHistoryCards(year(2026, "Only", 100), 2026, { 2026: 12 });
    expect(r.rise).toMatchObject({ previous_year: false, artists: [] });

    expect(r.drop).toMatchObject({ previous_year: false, artists: [] });
  });
});

// ---- from a real extraction result (synthetic history)
const PL = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];
const cet = (utc: number) => {
  const d = new Date(utc + 3600_000);
  return `${d.getUTCDate()} ${PL[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} CET`;
};
const block = (at: number, id: string, title: string, channel: string, app: "ytm" | "yt" = "ytm"): RawBlock => ({
  sourceApp: app === "ytm" ? "YouTube Music" : "YouTube",
  title,
  artistRaw: channel,
  url: `https://www.youtube.com/watch?v=${id}`,
  timeRaw: cet(at),
  isAd: false,
  channelUrl: `https://www.youtube.com/channel/UC${channel.replace(/\W/g, "")}`,
  tzLabel: "CET",
  timeIsUtc: false,
});

describe("historyEventsOf / historyCardsFromExtract", () => {
  it("local days, kinds and intent from the extraction; the regular-YouTube switch applies", async () => {
    const blocks: RawBlock[] = [];
    // Zalia on 3 days in Jan 2026 and back on 1 Mar (intent > 0: several days)
    for (const day of [3, 4, 5]) for (let i = 0; i < 3; i++) blocks.push(block(Date.UTC(2026, 0, day, 17, i * 4), "zaliaaaaaa" + i, `Noc ${i}`, "Zalia - Topic"));
    for (let i = 0; i < 3; i++) blocks.push(block(Date.UTC(2026, 2, 1, 17, i * 4), "zaliaaaaaa" + i, `Noc ${i}`, "Zalia - Topic"));
    // a regular-YouTube video on 23:30 UTC 31 Dec 2025 = 1 Jan 2026 local
    blocks.push(block(Date.UTC(2025, 11, 31, 23, 30), "ytvideo0001", "Gespenst", "Paula Hartmann - Topic", "yt"));
    const r = await extract(
      { watch: [{ label: "h", kind: "html", blocks }], searches: [], library: null, playlists: [], playlistIndex: null },
      { deviceZone: "Europe/Warsaw", summaryYear: 2026 }
    );
    const all = historyEventsOf(r, { includeRegularYt: true });
    const paula = all.find((e) => e.artist === "Paula Hartmann")!;
    expect(paula).toMatchObject({ year: 2026, month: "2026-01", day: "2026-01-01" });
    expect(historyEventsOf(r, { includeRegularYt: false }).some((e) => e.artist === "Paula Hartmann")).toBe(false);
    const zalia = all.filter((e) => e.artist === "Zalia");
    expect(zalia[0].recordingIntent).toBeGreaterThan(T.comebacks.minIntent);

    const cards = historyCardsFromExtract(r, { year: 2026, includeRegularYt: true });
    expect(cards.comebacks[0]).toMatchObject({ name: "Zalia", returns: 1, longest_gap_days: 54, longest_gap_return: "2026-03-01" });
    expect(cards.most_loyal.months_with_data).toBe(Object.values(r.monthsWithData).reduce((s, n) => s + n, 0));
  });
});

describe("batch 2 from the extraction", () => {
  it("guests, the channel, the local time and the length reach the history events; searches come with the artist's name", async () => {
    const blocks: RawBlock[] = [];
    const base = Date.UTC(2026, 0, 1, 2, 7); // 03:07 local on 1 Jan
    blocks.push(block(base, "zaliaaaaaa0", "Noc (feat. Gibbs)", "Zalia - Topic"));
    blocks.push(block(base + 4 * 60000, "zaliaaaaaa1", "Dzien", "Zalia - Topic"));
    // a set with a known length; the last entry of its session, so the listened time is capped at an hour (timing.ts)
    blocks.push(block(base + 8 * 60000, "kizoset0001", "Kizo | Boiler Room Berlin DJ Set", "Boiler Room"));
    blocks.push(block(base + 98 * 60000, "zaliaaaaaa1", "Dzien", "Zalia - Topic"));
    for (let d = 1; d < 20; d++) for (let i = 0; i < 3; i++) blocks.push(block(base + d * 86400000 + i * 4 * 60000, "zaliaaaaaa" + i, i ? `Dzien ${i}` : "Noc (feat. Gibbs)", "Zalia - Topic"));
    const searchAt = base + 30 * 86400000;
    blocks.push(block(searchAt + 60000, "zaliaaaaaa1", "Dzien", "Zalia - Topic"));
    blocks.push(block(searchAt + 5 * 60000, "zaliaaaaaa2", "Dzien 2", "Zalia - Topic"));
    const r = await extract(
      { watch: [{ label: "h", kind: "html", blocks }], searches: [{ query: "zalia", timeRaw: cet(searchAt), tzLabel: "CET", timeIsUtc: false }], library: null, playlists: [], playlistIndex: null },
      { deviceZone: "Europe/Warsaw", summaryYear: 2026, knownDurations: new Map([["kizoset0001", { sec: 5400, source: "youtube" }]]) }
    );
    const all = historyEventsOf(r, { includeRegularYt: true });
    expect(all[0]).toMatchObject({ artist: "Zalia", title: "Noc", time: "03:07", guests: ["Gibbs"], channel: "Zalia - Topic" });
    const set = all.find((e) => e.kind === "long")!;
    expect(set).toMatchObject({ artist: "Kizo", channel: "Boiler Room", durationSec: 5400, listenedSec: 3600 });

    const cards = historyCardsFromExtract(r, { year: 2026 });
    expect(cards.first_track).toMatchObject({ title: "Noc", artist: "Zalia", date: "2026-01-01", time: "03:07", later_plays: 19 });
    expect(cards.top_guest.guests[0]).toMatchObject({ name: "Gibbs", plays: 20, tracks: 1, own_plays: 0 });
    expect(cards.long_forms).toMatchObject({ count: 1, minutes: 60, items: [{ artist: "Kizo", channel: "Boiler Room", length_min: 90 }] });
    expect(cards.searched).toMatchObject({ count: 1, artists: [{ name: "Zalia", searches: 1, track: "Dzien" }] });
    expect(cards.year_long_track).toMatchObject({ artist: "Zalia", months: 1 });
  });
});

describe("card detail fields (design rework)", () => {
  it("most-loyal: the longest run of qualifying months in a row and the first month heard", () => {
    // Jan..Apr qualify (3 plays), May has 2, Jun..Aug qualify: longest run 4; first heard Dec 2024 (1 play)
    const q = (m: string) => times(3, (i) => ev(`${m}-${p2(i + 1)}`, "A"));
    const events = [ev("2024-12-05", "A"), ...["2025-01", "2025-02", "2025-03", "2025-04"].flatMap(q), ev("2025-05-01", "A"), ev("2025-05-02", "A"), ...["2025-06", "2025-07", "2025-08"].flatMap(q)];
    const a = computeHistoryCards(events, 2025, { 2024: 1, 2025: 8 }).most_loyal.artists[0];
    expect(a.months).toBe(7);
    expect(a.longest_streak).toBe(4);
    expect(a.first_month).toBe("2024-12");
  });

  it("most-loyal: a streak crosses the new year", () => {
    const q = (m: string) => times(3, (i) => ev(`${m}-${p2(i + 1)}`, "A"));
    const a = computeHistoryCards(["2024-11", "2024-12", "2025-01"].flatMap(q), 2025, { 2024: 2, 2025: 1 }).most_loyal.artists[0];
    expect(a.longest_streak).toBe(3);
  });

  it("loop-of-year: the longest single run (plays in a row) and its day", () => {
    const s = { song: "X|s", title: "S", kind: "loop" as const };
    const events = [ev("2026-02-01", "X", { ...s, loopCount: 4 }), ev("2026-03-01", "X", { ...s, loopCount: 7 }), ev("2026-03-02", "X", { ...s, loopCount: 3 })];
    const l = computeHistoryCards(events, 2026, { 2026: 12 }).loop_of_year!;
    expect(l.longest_run).toBe(7);
    expect(l.longest_run_day).toBe("2026-03-01");
  });

  it("comebacks: plays on the day of the longest return and the track played most that day", () => {
    const events = [
      ...times(10, (i) => ev(`2026-01-${p2(i + 1)}`, "A")),
      ev("2026-05-01", "A", { song: "A|x", title: "X" }),
      ev("2026-05-01", "A", { song: "A|y", title: "Y" }),
      ev("2026-05-01", "A", { song: "A|y", title: "Y" }),
      ev("2026-05-01", "A", { song: "A|y", title: "Y", kind: "skip" }),
    ];
    const c = computeHistoryCards(events, 2026, { 2026: 12 }).comebacks[0];
    expect(c.longest_gap_return).toBe("2026-05-01");
    expect(c.return_day_plays).toBe(3);
    expect(c.return_track).toBe("Y");
  });

  it("rise and drop: the artist's rank among all artists last year and this year (null with no plays)", () => {
    const events = [
      ...times(100, (i) => ev(`2025-01-${p2((i % 28) + 1)}`, "Big")),
      ...times(30, (i) => ev(`2025-02-${p2((i % 28) + 1)}`, "Riser")),
      ...times(300, (i) => ev(`2026-03-${p2((i % 28) + 1)}`, "Riser")),
      ...times(10, (i) => ev(`2026-03-${p2((i % 28) + 1)}`, "Big")),
      ...times(60, (i) => ev(`2025-04-${p2((i % 28) + 1)}`, "Gone")),
    ];
    const r = computeHistoryCards(events, 2026, { 2025: 12, 2026: 12 });
    const riser = r.rise.artists.find((a) => a.name === "Riser")!;
    expect([riser.prev_rank, riser.rank]).toEqual([3, 1]);
    const gone = r.drop.artists.find((a) => a.name === "Gone")!;
    expect([gone.prev_rank, gone.rank]).toEqual([2, null]);
  });
});

/** A play at an exact local minute; tsMs follows the clock so order and the 10-minute search window work. */
const at = (day: string, time: string, artist: string, o: Partial<HistoryEvent> = {}) => ev(day, artist, { tsMs: Date.parse(`${day}T${time}:00Z`), time, ...o });

describe("first-track (batch 2)", () => {
  it("the first play (not a skip) in the first 3 days, with its date, time and what the year did with it", () => {
    const s = { song: "uzi|what", title: "What You Saying" };
    const events = [
      at("2025-12-31", "23:50", "Old Year"),
      at("2026-01-02", "03:01", "Skipped", { kind: "skip" }),
      at("2026-01-02", "03:07", "Uzi", s),
      at("2026-01-02", "03:11", "Kizo", { song: "kizo|a", title: "Anthem" }),
      at("2026-01-02", "03:15", "Kizo", { song: "kizo|b", title: "Fog" }),
      at("2026-01-02", "03:19", "Uzi", { ...s, title: "What You Saying (Live)" }),
      at("2026-01-02", "03:23", "Kizo", { song: "kizo|a", title: "Anthem" }),
      at("2026-03-05", "10:00", "Uzi", s),
      at("2026-09-09", "10:00", "Uzi", s),
      at("2026-09-10", "10:00", "Uzi", { ...s, kind: "skip" }),
      ...times(5, (i) => at(`2026-02-${p2(i + 1)}`, "10:00", "Kizo", { song: "kizo|c", title: "C" })),
    ];
    const f = computeHistoryCards(events, 2026, { 2026: 12 }).first_track!;
    expect(f).toMatchObject({ title: "What You Saying", artist: "Uzi", date: "2026-01-02", time: "03:07", later_plays: 3, last_play: "2026-09-09", artist_plays: 4, artist_rank: 2, first_day_plays: 5 });
    expect(f.by_month).toEqual([2, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0]);
    expect(f.first_day.map((x) => [x.title, x.artist, x.time])).toEqual([
      ["What You Saying", "Uzi", "03:07"],
      ["Anthem", "Kizo", "03:11"],
      ["Fog", "Kizo", "03:15"],
      ["What You Saying (Live)", "Uzi", "03:19"],
    ]);
  });

  it("what came after it: the next play of anything, the artist's next play and the artist's months", () => {
    const events = [
      at("2026-01-01", "00:10", "Solo", { song: "solo|a", title: "Opener" }),
      at("2026-01-01", "00:11", "Skip", { kind: "skip" }),
      at("2026-01-04", "10:00", "Other", { song: "other|x", title: "X" }),
      at("2026-02-10", "21:30", "Solo", { song: "solo|b", title: "Second" }),
      at("2026-02-11", "21:30", "Solo", { song: "solo|b", title: "Second" }),
    ];
    const f = computeHistoryCards(events, 2026, { 2026: 12 }).first_track!;
    expect(f).toMatchObject({ later_plays: 0, first_day_plays: 1 });
    expect(f.next_play).toEqual({ title: "X", artist: "Other", date: "2026-01-04", time: "10:00" });
    expect(f.artist_next).toEqual({ title: "Second", date: "2026-02-10", time: "21:30" });
    expect(f.artist_by_month).toEqual([1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const alone = computeHistoryCards(events.slice(0, 2), 2026, { 2026: 12 }).first_track!;
    expect(alone.next_play).toBeNull();
    expect(alone.artist_next).toBeNull();
  });

  it("is null when the year's first play comes after 3 January", () => {
    expect(computeHistoryCards([at("2026-01-04", "00:10", "A")], 2026, { 2026: 12 }).first_track).toBeNull();
    expect(computeHistoryCards([at("2026-01-03", "23:50", "A")], 2026, { 2026: 12 }).first_track).not.toBeNull();
  });
});

describe("top-guest (batch 2)", () => {
  it("counts plays of recordings where the guest is not the main artist, in the year", () => {
    const events = [
      ...times(6, (i) => ev(`2026-02-${p2(i + 1)}`, "Host A", { song: "a|one", title: "One", guests: ["Gibbs"] })),
      ...times(4, (i) => ev(`2026-03-${p2(i + 1)}`, "Host B", { song: "b|two", title: "Two", guests: ["gibbs", "Other"] })),
      // the guest's own recording that lists them: not a guest spot
      ...times(9, (i) => ev(`2026-04-${p2(i + 1)}`, "Gibbs", { song: "g|own", title: "Own", guests: ["Gibbs"] })),
      ev("2026-05-01", "Host A", { song: "a|one", title: "One", guests: ["Gibbs"], kind: "skip" }),
      ev("2025-05-01", "Host A", { song: "a|one", title: "One", guests: ["Gibbs"] }),
      ...times(10, (i) => ev(`2026-06-${p2(i + 1)}`, "Solo")),
    ];
    const g = computeHistoryCards(events, 2026, { 2026: 12 }).top_guest;
    expect(g.guest_plays).toBe(10);
    expect(g.guest_share_pct).toBe(Math.round((100 * 10) / 29));
    expect(g.guests.map((x) => [x.name, x.plays, x.tracks])).toEqual([
      ["Gibbs", 10, 2],
      ["Other", 4, 1],
    ]);
    expect(g.guests[0]).toMatchObject({ own_plays: 9, host_count: 2, hosts: [{ name: "Host A", image: null, plays: 6 }, { name: "Host B", image: null, plays: 4 }], top_tracks: [{ title: "One", artist: "Host A", plays: 6 }, { title: "Two", artist: "Host B", plays: 4 }] });
  });

  it("has no guests without guest recordings", () => {
    expect(computeHistoryCards([ev("2026-01-01", "A")], 2026, { 2026: 1 }).top_guest).toEqual({ guest_plays: 0, guest_share_pct: 0, guests: [] });
  });
});

describe("year-long-track (batch 2)", () => {
  it("the song with plays in the most months; versions summed; ties by plays", () => {
    const months = (n: number) => Array.from({ length: n }, (_, i) => `2026-${p2(i + 1)}`);
    const events = [
      // 8 months, 8 plays, two versions of one song
      ...months(8).map((m, i) => ev(`${m}-05`, "Pezet", { song: "pezet|wendy", title: i % 4 === 0 ? "Wendy Darling (Live)" : "Wendy Darling" })),
      // 8 months too, but 9 plays: wins the tie
      ...months(8).map((m) => ev(`${m}-06`, "Kizo", { song: "kizo|a", title: "Anthem" })),
      ev("2026-01-07", "Kizo", { song: "kizo|a", title: "Anthem" }),
      // far more plays, in 2 months only
      ...times(40, (i) => ev(`2026-0${1 + (i % 2)}-10`, "Binge", { song: "binge|x", title: "X" })),
      ev("2026-11-01", "Late", { kind: "skip" }),
      ev("2025-12-01", "Kizo", { song: "kizo|a", title: "Anthem" }),
    ];
    const y = computeHistoryCards(events, 2026, { 2026: 12 }).year_long_track!;
    expect(y).toMatchObject({ title: "Anthem", artist: "Kizo", months: 8, plays: 9, months_in_year: 8, first_play: "2026-01-06", last_play: "2026-08-06", longest_streak: 8 });
    expect(y.by_month).toEqual([2, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0]);
    expect(y.runners.map((r) => [r.title, r.months, r.plays])).toEqual([
      ["Wendy Darling", 8, 8],
      ["X", 2, 40],
    ]);
  });

  it("the longest run of months in a row; null without plays in the year", () => {
    const events = ["01", "02", "04", "05", "06", "09"].map((m) => ev(`2026-${m}-03`, "A"));
    expect(computeHistoryCards(events, 2026, { 2026: 12 }).year_long_track).toMatchObject({ months: 6, longest_streak: 3, months_in_year: 6 });
    expect(computeHistoryCards([ev("2025-01-01", "A")], 2026, { 2025: 1 }).year_long_track).toBeNull();
  });
});

describe("long-forms (batch 2)", () => {
  it("long entries of the year by set: title, channel, length, times played, minutes", () => {
    const set = (day: string, artist: string, title: string, channel: string, durationSec: number, listenedSec: number) =>
      ev(day, artist, { kind: "long", song: `${artist}|${title}`, title, channel, durationSec, listenedSec });
    const events = [
      set("2026-02-01", "Kobosil", "Boiler Room Berlin", "Boiler Room", 3720, 3600),
      set("2026-03-01", "Kobosil", "Boiler Room Berlin", "Boiler Room", 3720, 1800),
      set("2026-03-02", "Overmono", "Boiler Room London", "Boiler Room", 3480, 3000),
      set("2026-04-01", "Amelie Lens", "Cercle Live Set", "Cercle", 5400, 5400),
      set("2025-04-01", "Amelie Lens", "Cercle Live Set", "Cercle", 5400, 5400),
      ev("2026-04-02", "Amelie Lens"),
    ];
    const l = computeHistoryCards(events, 2026, { 2026: 12 }).long_forms;
    expect(l).toMatchObject({ count: 4, distinct: 3, minutes: 230, top_channel: { name: "Boiler Room", plays: 3 } });
    expect(l.by_month).toEqual([0, 1, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(l.items).toEqual([
      { title: "Boiler Room Berlin", artist: "Kobosil", channel: "Boiler Room", length_min: 62, plays: 2, listened_min: 90, last_day: "2026-03-01" },
      { title: "Cercle Live Set", artist: "Amelie Lens", channel: "Cercle", length_min: 90, plays: 1, listened_min: 90, last_day: "2026-04-01" },
      { title: "Boiler Room London", artist: "Overmono", channel: "Boiler Room", length_min: 58, plays: 1, listened_min: 50, last_day: "2026-03-02" },
    ]);
  });

  it("is empty without long entries", () => {
    expect(computeHistoryCards([ev("2026-01-01", "A")], 2026, { 2026: 1 }).long_forms).toMatchObject({ count: 0, distinct: 0, minutes: 0, items: [], top_channel: null });
  });
});

describe("searched (batch 2)", () => {
  const ms = (day: string, time: string) => Date.parse(`${day}T${time}:00Z`);
  it("a search counts when the artist is played (not skipped) within 10 minutes, in the year", () => {
    const events = [
      at("2026-02-01", "10:05", "Zalia", { song: "z|noc", title: "Noc" }),
      at("2026-02-03", "10:02", "Zalia", { song: "z|noc", title: "Noc" }),
      at("2026-02-05", "10:03", "Zalia", { song: "z|dzien", title: "Dzien" }),
      at("2026-02-05", "20:11", "Zalia", { song: "z|dzien", title: "Dzien" }), // 11 minutes after the search
      at("2026-03-01", "09:01", "Kizo", { kind: "skip" }),
      at("2026-03-01", "09:04", "Kizo", { song: "k|a", title: "Anthem" }),
      at("2025-03-01", "09:04", "Kizo", { song: "k|a", title: "Anthem" }),
      ...times(4, (i) => at(`2026-05-${p2(i + 1)}`, "10:00", "Kizo")),
    ];
    const searches = [
      { artist: "Zalia", tsMs: ms("2026-02-01", "10:00") },
      { artist: "Zalia", tsMs: ms("2026-02-03", "10:00") },
      { artist: "Zalia", tsMs: ms("2026-02-05", "10:00") },
      { artist: "Zalia", tsMs: ms("2026-02-05", "20:00") }, // no play in time
      { artist: "Kizo", tsMs: ms("2026-03-01", "09:00") },
      { artist: "Kizo", tsMs: ms("2025-03-01", "09:00") }, // last year
      { artist: "Nobody", tsMs: ms("2026-03-01", "09:00") },
    ];
    const s = computeHistoryCards(events, 2026, { 2026: 12 }, searches).searched;
    expect(s).toMatchObject({ count: 4, distinct_artists: 2 });
    expect(s.by_month).toEqual([0, 3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(s.artists).toEqual([
      { name: "Zalia", image: null, searches: 3, track: "Noc", plays: 4, last_search: "2026-02-05" },
      { name: "Kizo", image: null, searches: 1, track: "Anthem", plays: 5, last_search: "2026-03-01" },
    ]);
    expect(s.busiest_day).toEqual({ date: "2026-02-01", count: 1 });
  });

  it("one search that matched two artists counts once in the total", () => {
    const t = ms("2026-02-01", "10:00");
    const events = [at("2026-02-01", "10:02", "A"), at("2026-02-01", "10:04", "B")];
    const s = computeHistoryCards(events, 2026, { 2026: 1 }, [{ artist: "A", tsMs: t }, { artist: "B", tsMs: t }]).searched;
    expect(s.count).toBe(1);
    expect(s.distinct_artists).toBe(2);
  });

  it("is empty without searches", () => {
    expect(computeHistoryCards([ev("2026-01-01", "A")], 2026, { 2026: 1 }).searched).toMatchObject({ count: 0, artists: [], busiest_day: null });
  });
});
