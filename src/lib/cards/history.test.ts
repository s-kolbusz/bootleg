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
