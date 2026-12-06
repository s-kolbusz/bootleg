import { describe, expect, it } from "vitest";
import type { CsvFile } from "../takeout/ingest";
import { buildSaved, fillFromOEmbed, libraryIndex, type SavedItem } from "./saved";

const H = ["Identyfikator filmu", "Sygnatura czasowa utworzenia filmu z playlisty"];
const T0 = Date.UTC(2026, 2, 1, 12);
const iso = (ms: number) => new Date(ms).toISOString().replace(".000Z", "+00:00");
const pl = (name: string, rows: [string, number][]): CsvFile => ({ name, rows: [H, ...rows.map(([id, t]) => [id, iso(t)])] });
const id = (i: number) => `v${String(i).padStart(10, "0")}`;
const run = (n: number, stepSec: number, from = 0) => Array.from({ length: n }, (_, i) => [id(from + i), T0 + i * stepSec * 1000] as [string, number]);

describe("buildSaved", () => {
  it("one item per video, earliest date, playlist count", () => {
    const r = buildSaved([pl("a", [["aaaaaaaaaaa", T0 + 5000]]), pl("b", [["aaaaaaaaaaa", T0]])], new Set());
    expect(r).toEqual([{ videoId: "aaaaaaaaaaa", addedAt: T0, playlists: 2, bulk: false, played: false, artist: -1 }]);
  });

  it("the same playlist from two exports counts as one playlist", () => {
    const r = buildSaved([pl("a", [["aaaaaaaaaaa", T0]]), pl("a", [["aaaaaaaaaaa", T0], ["bbbbbbbbbbb", T0 + 60_000]])], new Set());
    expect(r.map((x) => x.playlists)).toEqual([1, 1]);
  });

  it("bulk import: at least 10 items, each at most 5 s apart", () => {
    expect(buildSaved([pl("a", run(12, 3))], new Set()).every((x) => x.bulk)).toBe(true);
    expect(buildSaved([pl("a", run(9, 3))], new Set()).some((x) => x.bulk)).toBe(false);
    expect(buildSaved([pl("a", run(12, 10))], new Set()).some((x) => x.bulk)).toBe(false);
    const mixed = buildSaved([pl("a", [...run(10, 2), [id(99), T0 + 3_600_000]])], new Set());
    expect(mixed.filter((x) => x.bulk)).toHaveLength(10);
  });

  it("played follows the history", () => {
    const r = buildSaved([pl("a", [["aaaaaaaaaaa", T0], ["bbbbbbbbbbb", T0]])], new Set(["bbbbbbbbbbb"]));
    expect(r.map((x) => x.played)).toEqual([false, true]);
  });
});

describe("libraryIndex", () => {
  it("album and artists by video ID", () => {
    const lib: CsvFile = {
      name: "music library songs.csv",
      rows: [
        ["Identyfikator filmu", "Song Title", "Album Title", "Artist Name 1", "Artist Name 2", "Artist Name 3"],
        ["aaaaaaaaaaa", "Talk", "Talk - Single", "Fred again..", "Jozzy", ""],
      ],
    };
    expect(libraryIndex(lib).get("aaaaaaaaaaa")).toEqual({ title: "Talk", album: "Talk - Single", artists: ["Fred again..", "Jozzy"] });
    expect(libraryIndex(null).size).toBe(0);
  });
});

describe("fillFromOEmbed", () => {
  const items = (): SavedItem[] =>
    Array.from({ length: 10 }, (_, i) => ({ videoId: id(i), addedAt: T0, playlists: 1, bulk: false, played: i === 0, artist: -1 }));

  it("at most 4 requests at once, only unplayed items without a title, skip list honored", async () => {
    let inFlight = 0;
    let max = 0;
    const asked: string[] = [];
    const fetcher = async (v: string) => {
      asked.push(v);
      inFlight += 1;
      max = Math.max(max, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight -= 1;
      return v === id(5) ? null : { title: `Title ${v}`, author_name: `Channel ${v}` };
    };
    const list = items();
    const progress: number[] = [];
    await fillFromOEmbed(list, fetcher, { concurrency: 4, skip: new Set([id(9)]), onProgress: (d) => progress.push(d) });
    expect(max).toBe(4);
    expect(asked).not.toContain(id(0));
    expect(asked).not.toContain(id(9));
    expect(asked).toHaveLength(8);
    expect(list[1]).toMatchObject({ title: `Title ${id(1)}`, channel: `Channel ${id(1)}` });
    expect(list[5].title).toBeUndefined();
    expect(progress[progress.length - 1]).toBe(8);
  });

  it("a failing request leaves the item as it was", async () => {
    const list = items();
    await fillFromOEmbed(list, async () => {
      throw new Error("offline");
    }, { concurrency: 4 });
    expect(list.every((x) => x.title === undefined)).toBe(true);
  });
});
