import { describe, expect, it } from "vitest";
import { buildQueues } from "./queue";
import type { Artist, Recording } from "./types";

const artist = (i: number): Artist => ({ key: `a${i}`, name: `A ${i}`, channelIds: [`UC${i}`], collective: false, firstSeen: 0, intent: 0 });
const rec = (_i: number, a: number, title: string, videoIds: string[]): Recording => ({
  key: `a${a}|${title}|`, songKey: `a${a}|${title}`, title, artist: a, guests: [], version: null, videoIds, clipVideoIds: [], inLibrary: false, durationSec: null, durationSource: null, intent: 0,
});

describe("buildQueues", () => {
  it("2+ plays in the year go to the main queue, 1 play to the background", () => {
    const artists = [artist(0), artist(1)];
    const recs = [rec(0, 0, "x", ["v0"]), rec(1, 1, "y", ["v1"])];
    const plays = [{ artist: 0, year: 2026, videoId: "v0" }, { artist: 0, year: 2026, videoId: "v0" }, { artist: 1, year: 2026, videoId: "v1" }, { artist: 1, year: 2025, videoId: "v1" }];
    const q = buildQueues(artists, recs, plays, 2026, new Set());
    expect(q.enrichQueue.map((c) => c.key)).toEqual(["a0"]);
    expect(q.enrichQueueBackground.map((c) => c.key)).toEqual(["a1"]);
  });

  it("a candidate carries names and IDs, no counts or dates; up to 3 titles by plays", () => {
    const artists = [artist(0)];
    const recs = [rec(0, 0, "one", ["v1"]), rec(1, 0, "two", ["v2", "v2b"]), rec(2, 0, "three", ["v3"]), rec(3, 0, "four", ["v4"])];
    const plays = ["v2", "v2", "v2b", "v3", "v3", "v1", "v4"].map((videoId) => ({ artist: 0, year: 2026, videoId }));
    plays.push({ artist: 0, year: 2026, videoId: "v1" });
    const [c] = buildQueues(artists, recs, plays, 2026, new Set()).enrichQueue;
    expect(Object.keys(c).sort()).toEqual(["channelIds", "key", "name", "sampleTitles", "videoIds"]);
    expect(c.sampleTitles).toEqual(["two", "one", "three"]);
    expect(c.videoIds).toEqual(["v1", "v2", "v2b", "v3", "v4"]);
  });

  it("2 001 candidates: 2 000 in the main queue, the rest in the background; saved artists added over the cap", () => {
    const n = 2003;
    const artists = Array.from({ length: n }, (_, i) => artist(i));
    // artist 2000 has the fewest plays among the 2 001 with 2+, so it is the one over the cap
    const plays = Array.from({ length: 2001 }, (_, i) => Array.from({ length: i < 2000 ? 3 : 2 }, () => ({ artist: i, year: 2026, videoId: `v${i}` }))).flat();
    plays.push({ artist: 2001, year: 2026, videoId: "v2001" });
    const q = buildQueues(artists, [], plays, 2026, new Set([2001, 2002]));
    expect(q.enrichQueue).toHaveLength(2002);
    expect(q.enrichQueue.slice(2000).map((c) => c.key)).toEqual(["a2001", "a2002"]);
    expect(q.enrichQueueBackground.map((c) => c.key)).toEqual(["a2000"]);
  });

  it("seedAll: every artist with 2+ plays in the whole history", () => {
    const artists = [artist(0), artist(1)];
    const plays = [{ artist: 0, year: 2020, videoId: "v" }, { artist: 0, year: 2021, videoId: "v" }, { artist: 1, year: 2026, videoId: "w" }];
    const q = buildQueues(artists, [], plays, 2026, new Set(), { seedAll: true });
    expect(q.enrichQueue.map((c) => c.key)).toEqual(["a0"]);
    expect(q.enrichQueueBackground.map((c) => c.key)).toEqual(["a1"]);
  });
});
