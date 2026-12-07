import { describe, expect, it } from "vitest";
import { artistKey } from "../src/lib/extract/artist";
import { fakeFetch } from "../worker/sources/__fixtures__/fake";
import { sqliteDb } from "../worker/test/sqlite";
import { popularArtists, queuePopular } from "./seed-popular";

const chart = (names: string[]) => ({ data: names.map((name, i) => ({ id: i + 1, name, type: "artist" })), total: names.length });
const top = (tag: string, names: string[]) => ({ topartists: { artist: names.map((name) => ({ name, mbid: "", url: "" })), "@attr": { tag } } });

function sources() {
  return fakeFetch([
    ["api.deezer.com/genre", { data: [{ id: 0, name: "All" }, { id: 464, name: "Metal" }, { id: 129, name: "Jazz" }] }],
    ["chart/0/artists", chart(["Taco Hemingway", "Sia"])],
    ["chart/464/artists", chart(["Gojira", "Sia"])],
    ["chart/129/artists", chart(["Kamasi Washington"])],
    [/tag=death(%20|\+)metal/, top("death metal", ["Gojira", "Cannibal Corpse", "Death"])],
    [/tag=jazz/, top("jazz", ["Kamasi Washington", "Miles Davis", "Café Tacvba"])],
  ]);
}

describe("popularArtists", () => {
  it("joins Deezer charts and Last.fm tags without repeats, keyed like the client's artists", async () => {
    const f = sources();
    const waits: string[] = [];
    const list = await popularArtists({ f, wait: async (s) => void waits.push(s), lastfmKey: "k", tags: ["death metal", "jazz"] });
    const names = list.map((a) => a.name);
    expect(names.sort()).toEqual(["Café Tacvba", "Cannibal Corpse", "Death", "Gojira", "Kamasi Washington", "Miles Davis", "Sia", "Taco Hemingway"].sort());
    for (const a of list) expect(a).toEqual({ key: artistKey(a.name), name: a.name, channelIds: [], sampleTitles: [] });
    expect(new Set(list.map((a) => a.key)).size).toBe(list.length);
    // every request waits for its own source's pace: 1 genre list + 3 charts on Deezer, 2 tags on Last.fm
    expect(waits.filter((s) => s === "deezer").length).toBe(4);
    expect(waits.filter((s) => s === "lastfm").length).toBe(2);
    expect(f.calls.filter((u) => u.includes("tag.gettopartists")).every((u) => /limit=200/.test(u))).toBe(true);
  });

  it("skips Last.fm without a key and asks only --limit genres and tags", async () => {
    const f = sources();
    const list = await popularArtists({ f, wait: async () => {}, tags: ["death metal", "jazz"], limit: 1 });
    expect(f.calls.some((u) => u.includes("audioscrobbler"))).toBe(false);
    expect(f.calls.filter((u) => u.includes("/chart/")).length).toBe(1);
    expect(list.map((a) => a.name).sort()).toEqual(["Sia", "Taco Hemingway"]);
  });
});

describe("popularArtists, source by source", () => {
  it("hands over each chart's and tag's new artists as it goes, and logs and skips a failing tag", async () => {
    const f = fakeFetch([
      ["api.deezer.com/genre", { data: [{ id: 0, name: "All" }] }],
      ["chart/0/artists", chart(["Taco Hemingway", "Sia"])],
      [/tag=broken/, { error: 29, message: "Rate limit" }, 500],
      [/tag=jazz/, top("jazz", ["Sia", "Miles Davis"])],
    ]);
    const batches: string[][] = [];
    const logs: string[] = [];
    const list = await popularArtists({
      f,
      wait: async () => {},
      lastfmKey: "k",
      tags: ["broken", "jazz"],
      log: (s) => void logs.push(s),
      onBatch: async (items) => void batches.push(items.map((a) => a.name)),
    });
    expect(batches).toEqual([["Taco Hemingway", "Sia"], ["Miles Davis"]]);
    expect(logs.some((l) => l.includes("broken"))).toBe(true);
    expect(list.map((a) => a.name)).toEqual(["Taco Hemingway", "Sia", "Miles Davis"]);
  });
});

describe("queuePopular", () => {
  it("queues the new artists through the Worker's own handler and leaves known ones", async () => {
    const db = sqliteDb(":memory:", { plans: false });
    await db.run("INSERT INTO artists (key, name, status, checked_at) VALUES ('sia', 'Sia', 'ok', 1)");
    const r = await queuePopular(db, [
      { key: "sia", name: "Sia", channelIds: [], sampleTitles: [] },
      { key: "gojira", name: "Gojira", channelIds: [], sampleTitles: [] },
    ]);
    expect(r).toEqual({ listed: 2, known: 1, queued: 1 });
    expect(await db.all("SELECT kind, key FROM queue")).toEqual([{ kind: "artist", key: "gojira" }]);
  });
});
