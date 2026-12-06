import { describe, expect, it } from "vitest";
import { fmt, makeJson } from "../__fixtures__/synthetic";
import { classifyEvents } from "./classify";
import { createJsonParser, stripTitleAffixes, type RawBlock } from "./history";

const t = (s: number) => fmt.en(new Date(2026, 5, 1, 12, 0, s));
const block = (b: Partial<RawBlock>): RawBlock => ({
  sourceApp: "YouTube",
  title: "Some video",
  artistRaw: "Some Channel",
  url: "https://www.youtube.com/watch?v=abcdef1",
  timeRaw: t(0),
  isAd: false,
  channelUrl: "",
  tzLabel: "CET",
  timeIsUtc: false,
  ...b,
});

describe("classifyEvents: YouTube Music vs regular YouTube", () => {
  const ytm = block({ sourceApp: "YouTube Music", title: "Track A", artistRaw: "Nova Fjord - Topic", url: "https://music.youtube.com/watch?v=ytmvid1", timeRaw: t(0) });

  it("keeps every YouTube Music play", () => {
    const { events } = classifyEvents([ytm]);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ source: "ytm", artist: "Nova Fjord", title: "Track A" });
  });

  it("counts regular YouTube only when it is clearly music", () => {
    const blocks = [
      ytm,
      block({ title: "Track B", artistRaw: "Other Artist - Topic", url: "https://www.youtube.com/watch?v=topic01", timeRaw: t(10) }),
      block({ title: "Track A (live)", artistRaw: "Nova Fjord", url: "https://www.youtube.com/watch?v=known01", timeRaw: t(20) }),
      block({ title: "Track A", artistRaw: "Somebody", url: "https://www.youtube.com/watch?v=ytmvid1", timeRaw: t(30) }),
      block({ title: "Song X (Official Music Video)", artistRaw: "Big Label Records", url: "https://www.youtube.com/watch?v=label01", timeRaw: t(40) }),
      block({ title: "Weekly tech podcast #12", artistRaw: "Nova Fjord", url: "https://www.youtube.com/watch?v=pod0001", timeRaw: t(50) }),
      block({ title: "How to bake bread", artistRaw: "Kitchen Channel", url: "https://www.youtube.com/watch?v=bread01", timeRaw: t(60) }),
      block({ title: "Track C", artistRaw: "Other Artist - Topic", url: "https://www.youtube.com/shorts/short01", timeRaw: t(70) }),
    ];
    const { events } = classifyEvents(blocks, true);
    expect(events.map((e) => e.source)).toEqual(["ytm", "yt_music", "yt_music", "yt_music", "yt_music"]);
    expect(events.map((e) => e.videoId)).toEqual(["ytmvid1", "topic01", "known01", "ytmvid1", "label01"]);
  });

  it("drops regular YouTube entirely when includeRegularYt is false", () => {
    const blocks = [ytm, block({ title: "Track B", artistRaw: "Other Artist - Topic", url: "https://www.youtube.com/watch?v=topic01", timeRaw: t(10) })];
    expect(classifyEvents(blocks, false).events.map((e) => e.source)).toEqual(["ytm"]);
  });

  it("ignores ads and entries without a video", () => {
    const blocks = [
      { ...ytm, isAd: true },
      block({ sourceApp: "YouTube Music", url: "https://music.youtube.com/search?q=x" }),
    ];
    expect(classifyEvents(blocks).events).toHaveLength(0);
  });

  it("counts unreadable timestamps instead of silently dropping them", () => {
    const r = classifyEvents([{ ...ytm, timeRaw: "gestern um 12" }, ytm]);
    expect(r.unparsedDates).toBe(1);
    expect(r.videoEntries).toBe(2);
    expect(r.events).toHaveLength(1);
  });

  it("computes the gap to the next music event", () => {
    const blocks = [ytm, { ...ytm, timeRaw: t(5) }, { ...ytm, timeRaw: t(205) }];
    expect(classifyEvents(blocks).events.map((e) => e.gapSec)).toEqual([5, 200, null]);
  });
});

describe("JSON titles", () => {
  const plays = Array.from({ length: 30 }, (_, i) => ({
    app: "ytm" as const,
    title: `Song ${i}`,
    channel: "Nova Fjord - Topic",
    videoId: `jsonvid${i}`,
    time: new Date(Date.UTC(2026, 0, 1 + i, 12)).toISOString(),
  }));
  const parse = (text: string) => {
    const p = createJsonParser();
    // feed in awkward chunk sizes to exercise the streaming splitter
    for (let i = 0; i < text.length; i += 37) p.push(text.slice(i, i + 37));
    const blocks = p.end();
    stripTitleAffixes(blocks);
    return blocks;
  };

  it("strips a localized prefix found in nearly every title", () => {
    expect(parse(makeJson(plays, (x) => `Obejrzano: ${x}`)).map((b) => b.title)).toContain("Song 7");
    expect(parse(makeJson(plays, (x) => `Vous avez regardé ${x}`))[3].title).toBe("Song 3");
  });

  it("strips a localized suffix (German)", () => {
    expect(parse(makeJson(plays, (x) => `${x} angesehen`))[0].title).toBe("Song 0");
  });

  it("marks ads from the details field", () => {
    const blocks = parse(makeJson([{ ...plays[0], ad: true }, plays[1]]));
    expect(blocks.map((b) => b.isAd)).toEqual([true, false]);
  });
});
