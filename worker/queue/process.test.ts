import { describe, expect, it } from "vitest";
import { sqliteDb } from "../test/sqlite";
import { TAXONOMY_VERSION } from "../taxonomy/data";
import { deezerArtistSearch, deezerTrackDetail, deezerTrackSearch, fakeFetch, type Route } from "../sources/__fixtures__/fake";
import { utcDay } from "./process";
import { videos } from "../api/videos";
import { cleanup, enqueue, kickAlarmAt, nextPacificMidnight, Pacer, processOne, queueSize, videoBatches } from "./process";

const NOW = Date.parse("2026-12-06T20:00:00Z");

function clock(start = NOW) {
  let t = start;
  const slept: number[] = [];
  return {
    now: () => t,
    sleep: async (ms: number) => {
      slept.push(ms);
      t += ms;
    },
    slept,
  };
}

const artistRoutes: Route[] = [
  ["search/artist", deezerArtistSearch([{ id: 5, name: "Kizo" }])],
  ["search/track", deezerTrackSearch([{ id: 50, title: "Hot", artistId: 5, artist: "Kizo" }])],
  ["/track/50", deezerTrackDetail(50, 5, "Kizo")],
  ["/related", { data: [{ name: "Bedoes 2115" }, { name: "Szpaku" }] }],
  ["ws/2/recording", { recordings: [{ "artist-credit": [{ artist: { id: "mb-5", name: "Kizo" } }] }] }],
  ["ws/2/artist/mb-5", { id: "mb-5", country: "PL", tags: [{ name: "polish hip hop", count: 2 }] }],
  ["list=search", { query: { search: [{ title: "Q5" }] } }],
  [/ids=Q5&props=claims/, { entities: { Q5: { claims: { P136: [{ mainsnak: { datavalue: { value: { id: "Q1" } } } }] } } } }],
  [/ids=Q1&props=labels/, { entities: { Q1: { labels: { en: { value: "trap music" } } } } }],
  ["artist.gettoptags", { toptags: { "@attr": { artist: "Kizo" }, tag: [{ name: "Polish Trap", count: 80 }] } }],
];
const kizo = { kind: "artist" as const, key: "kizo", input: { name: "Kizo", channelIds: ["UCkizo"], sampleTitles: ["Hot"] } };
const ENV = { LASTFM_API_KEY: "k", YOUTUBE_API_KEY: "y" };

describe("processOne: artist", () => {
  it("stores raw facts from every source and empties the queue", async () => {
    const db = sqliteDb();
    const c = clock();
    await enqueue(db, [kizo], NOW);
    expect(await processOne(db, fakeFetch(artistRoutes), ENV, new Pacer(c.now, c.sleep), NOW)).toBe("done");
    expect(await db.all("SELECT key, deezer_id, mb_id, status, country FROM artists")).toEqual([
      { key: "kizo", deezer_id: 5, mb_id: "mb-5", status: "ok", country: "PL" },
    ]);
    const [a] = await db.all<{ tags: string; similar: string; view_version: string }>("SELECT tags, similar, view_version FROM artists");
    expect([...new Set((JSON.parse(a.tags) as string[][]).map((t) => t[0]))]).toEqual(["lastfm", "musicbrainz", "wikidata"]);
    expect((JSON.parse(a.similar) as string[][]).map((x) => x[0])).toEqual(["bedoes 2115", "szpaku"]);
    expect(a.view_version).toBe(TAXONOMY_VERSION);
    expect(await db.all("SELECT channel_id, artist_key FROM channels")).toEqual([{ channel_id: "UCkizo", artist_key: "kizo" }]);
    expect((await db.all("SELECT title_key, release_year FROM tracks"))).toEqual([{ title_key: "hot", release_year: 2021 }]);
    expect(await db.all("SELECT * FROM queue")).toEqual([]);
  });
  it("replaces the cached view of a re-checked artist so the next answer uses the new facts", async () => {
    const db = sqliteDb();
    const c = clock();
    await db.run("INSERT INTO artists (key, name, status, checked_at, view, view_version) VALUES ('kizo', 'Kizo', 'ok', 0, '{\"stale\":1}', ?)", TAXONOMY_VERSION);
    await enqueue(db, [kizo], NOW);
    await processOne(db, fakeFetch(artistRoutes), ENV, new Pacer(c.now, c.sleep), NOW);
    expect((await db.all<{ view: string }>("SELECT view FROM artists"))[0].view).not.toContain("stale");
  });
  it("makes no Last.fm call without a key", async () => {
    const db = sqliteDb();
    const c = clock();
    const f = fakeFetch(artistRoutes);
    await enqueue(db, [kizo], NOW);
    await processOne(db, f, { YOUTUBE_API_KEY: "y" }, new Pacer(c.now, c.sleep), NOW);
    expect(f.calls.some((u) => u.includes("audioscrobbler"))).toBe(false);
  });
  it("stops asking Last.fm at 49 000 calls in a month", async () => {
    const db = sqliteDb();
    const c = clock();
    const f = fakeFetch(artistRoutes);
    await db.run("INSERT INTO usage (day, metric, value) VALUES ('2026-12', 'lastfm_calls', 49000)");
    await enqueue(db, [kizo], NOW);
    await processOne(db, f, ENV, new Pacer(c.now, c.sleep), NOW);
    expect(f.calls.some((u) => u.includes("audioscrobbler"))).toBe(false);
  });
  it("retries later on a temporary failure and gives up after 5 tries", async () => {
    const db = sqliteDb();
    const c = clock();
    const broken = fakeFetch([["search/artist", {}, 503]]);
    await enqueue(db, [kizo], NOW);
    expect(await processOne(db, broken, ENV, new Pacer(c.now, c.sleep), NOW)).toBe("done");
    expect(await db.all("SELECT tries, next_try FROM queue")).toEqual([{ tries: 1, next_try: NOW + 2 * 60_000 }]);
    await db.run("UPDATE queue SET tries = 4, next_try = ?", NOW);
    await processOne(db, broken, ENV, new Pacer(c.now, c.sleep), NOW);
    expect(await db.all("SELECT * FROM queue")).toEqual([]);
    expect(await db.all("SELECT status FROM artists")).toEqual([{ status: "not-found" }]);
  });
});

describe("processOne: MusicBrainz throttled (503 per shared IP)", () => {
  const mbDown: Route[] = [["musicbrainz.org", {}, 503], ...artistRoutes];
  const queue = (db: ReturnType<typeof sqliteDb>) => db.all("SELECT kind, key, tries FROM queue ORDER BY kind");

  it("keeps the Deezer facts at once and asks MusicBrainz later in its own queue item", async () => {
    const db = sqliteDb();
    const c = clock();
    await enqueue(db, [kizo], NOW);
    expect(await processOne(db, fakeFetch(mbDown), ENV, new Pacer(c.now, c.sleep), NOW)).toBe("done");
    expect(await db.all("SELECT key, deezer_id, mb_id, status FROM artists")).toEqual([{ key: "kizo", deezer_id: 5, mb_id: null, status: "ok" }]);
    expect(await queue(db)).toEqual([{ kind: "mb", key: "kizo", tries: 0 }]);
    expect(await queueSize(db)).toBe(1);
  });

  it("pauses MusicBrainz after a 503: the next artist makes no MusicBrainz call and is queued for later", async () => {
    const db = sqliteDb();
    const c = clock();
    const pacer = new Pacer(c.now, c.sleep);
    const f = fakeFetch(mbDown);
    await enqueue(db, [kizo, { ...kizo, key: "kizo2" }], NOW);
    await processOne(db, f, ENV, pacer, NOW);
    const mbCalls = f.calls.filter((u) => u.includes("musicbrainz.org")).length;
    await processOne(db, f, ENV, pacer, NOW);
    expect(f.calls.filter((u) => u.includes("musicbrainz.org")).length).toBe(mbCalls);
    expect(await queue(db)).toEqual([{ kind: "mb", key: "kizo", tries: 0 }, { kind: "mb", key: "kizo2", tries: 0 }]);
  });

  it("the follow-up adds the MusicBrainz and Wikidata tags and drops the cached view", async () => {
    const db = sqliteDb();
    const c = clock();
    await enqueue(db, [kizo], NOW);
    await processOne(db, fakeFetch(mbDown), ENV, new Pacer(c.now, c.sleep), NOW);
    await db.run("UPDATE artists SET view = '{\"stale\":1}'");
    await db.run("UPDATE queue SET next_try = ?", NOW);
    expect(await processOne(db, fakeFetch(artistRoutes), ENV, new Pacer(c.now, c.sleep), NOW + 3_600_000)).toBe("done");
    expect(await db.all("SELECT mb_id, country, status FROM artists")).toEqual([{ mb_id: "mb-5", country: "PL", status: "ok" }]);
    const [a] = await db.all<{ tags: string; view: string }>("SELECT tags, view FROM artists");
    expect([...new Set((JSON.parse(a.tags) as string[][]).map((t) => t[0]))]).toEqual(["lastfm", "musicbrainz", "wikidata"]);
    expect(a.view).not.toContain("stale");
    expect(await db.all("SELECT * FROM queue")).toEqual([]);
  });

  it("finds the Wikidata genres through the Deezer id while MusicBrainz is down", async () => {
    const db = sqliteDb();
    const c = clock();
    const f = fakeFetch(mbDown);
    await enqueue(db, [kizo], NOW);
    await processOne(db, f, ENV, new Pacer(c.now, c.sleep), NOW);
    expect(f.calls.some((u) => u.includes("P2722%3D5"))).toBe(true);
    const [a] = await db.all<{ tags: string }>("SELECT tags FROM artists");
    expect((JSON.parse(a.tags) as string[][]).filter((t) => t[0] === "wikidata").map((t) => t[1])).toEqual(["trap"]);
  });

  it("the follow-up keeps the Wikidata genres found through Deezer and does not ask Wikidata again", async () => {
    const db = sqliteDb();
    const c = clock();
    await enqueue(db, [kizo], NOW);
    await processOne(db, fakeFetch(mbDown), ENV, new Pacer(c.now, c.sleep), NOW);
    await db.run("UPDATE queue SET next_try = ?", NOW);
    const f = fakeFetch(artistRoutes);
    await processOne(db, f, ENV, new Pacer(c.now, c.sleep), NOW + 3_600_000);
    expect(f.calls.some((u) => u.includes("wikidata.org"))).toBe(false);
    const [a] = await db.all<{ tags: string }>("SELECT tags FROM artists");
    expect((JSON.parse(a.tags) as string[][]).filter((t) => t[0] === "wikidata").map((t) => t[1])).toEqual(["trap"]);
  });

  it("the follow-up marks the artist as checked now, so a compaction running meanwhile does not take the older row", async () => {
    const db = sqliteDb();
    const c = clock();
    await enqueue(db, [kizo], NOW);
    await processOne(db, fakeFetch(mbDown), ENV, new Pacer(c.now, c.sleep), NOW);
    await db.run("UPDATE queue SET next_try = ?", NOW);
    expect(await processOne(db, fakeFetch(artistRoutes), ENV, new Pacer(c.now, c.sleep), NOW + 3_600_000)).toBe("done");
    expect(await db.all("SELECT checked_at FROM artists")).toEqual([{ checked_at: NOW + 3_600_000 }]);
  });

  it("the follow-up backs off for hours and gives up quietly after 8 tries, keeping the artist", async () => {
    const db = sqliteDb();
    const c = clock();
    await enqueue(db, [kizo], NOW);
    await processOne(db, fakeFetch(mbDown), ENV, new Pacer(c.now, c.sleep), NOW);
    await db.run("UPDATE queue SET next_try = ?", NOW);
    await processOne(db, fakeFetch(mbDown), ENV, new Pacer(c.now, c.sleep), NOW);
    const [{ next_try }] = await db.all<{ next_try: number }>("SELECT next_try FROM queue");
    expect(next_try - NOW).toBeGreaterThanOrEqual(10 * 60_000);
    await db.run("UPDATE queue SET tries = 7, next_try = ?", NOW);
    await processOne(db, fakeFetch(mbDown), ENV, new Pacer(c.now, c.sleep), NOW);
    expect(await db.all("SELECT * FROM queue")).toEqual([]);
    expect(await db.all("SELECT key, status FROM artists")).toEqual([{ key: "kizo", status: "ok" }]);
  });
});

describe("processOne: unexpected errors", () => {
  it("backs off instead of retrying the same item at once", async () => {
    const db = sqliteDb();
    const c = clock();
    await enqueue(db, [kizo], NOW);
    await processOne(db, fakeFetch([["search/artist", { data: "not a list" }]]), ENV, new Pacer(c.now, c.sleep), NOW);
    expect(await db.all("SELECT tries FROM queue")).toEqual([{ tries: 1 }]);
  });
});

describe("Pacer", () => {
  it("keeps MusicBrainz calls ≥ 1.1 s and Last.fm calls ≥ 0.5 s apart", async () => {
    const c = clock();
    const p = new Pacer(c.now, c.sleep);
    await p.wait("musicbrainz");
    await p.wait("musicbrainz");
    await p.wait("lastfm");
    await p.wait("lastfm");
    expect(c.slept).toEqual([1100, 500]);
  });
});

describe("processOne: videos", () => {
  const ids = Array.from({ length: 120 }, (_, i) => `v${String(i).padStart(10, "0")}`);
  it("asks YouTube 50 ids at a time and counts units by Pacific day", async () => {
    const db = sqliteDb();
    const c = clock();
    const f = fakeFetch([[
      "youtube/v3/videos",
      { items: ids.map((id) => ({ id, contentDetails: { duration: "PT3M" } })) },
    ]]);
    await enqueue(db, await videoBatches(db, ids), NOW);
    expect((await db.all("SELECT * FROM queue")).length).toBe(3);
    for (let i = 0; i < 3; i++) await processOne(db, f, ENV, new Pacer(c.now, c.sleep), NOW);
    expect(f.calls.length).toBe(3);
    expect(await db.all("SELECT day, value FROM usage WHERE metric = 'youtube_units'")).toEqual([{ day: "2026-12-06", value: 3 }]);
    expect((await db.all("SELECT * FROM videos")).length).toBe(120);
  });
  it("on quotaExceeded keeps the ids queued until Pacific midnight", async () => {
    const db = sqliteDb();
    const c = clock();
    const f = fakeFetch([["youtube/v3/videos", { error: { errors: [{ reason: "quotaExceeded" }] } }, 403]]);
    await enqueue(db, await videoBatches(db, ids.slice(0, 2)), NOW);
    expect(await processOne(db, f, ENV, new Pacer(c.now, c.sleep), NOW)).toBe("limit");
    const next = Date.parse("2026-12-07T08:00:00Z");
    expect(await db.all("SELECT next_try, input FROM queue")).toEqual([{ next_try: next, input: JSON.stringify(ids.slice(0, 2)) }]);
    expect(nextPacificMidnight(NOW)).toBe(next);
  });
  it("is idle with an empty queue", async () => {
    const c = clock();
    expect(await processOne(sqliteDb(), fakeFetch([]), ENV, new Pacer(c.now, c.sleep), NOW)).toBe("idle");
  });
});

describe("rows written per item (schema 0002)", () => {
  it("processing an artist with 4 tags and 10 similar artists changes at most 5 rows", async () => {
    const db = sqliteDb();
    const c = clock();
    const ten = Array.from({ length: 10 }, (_, i) => ({ name: `Similar ${i}` }));
    const routes: Route[] = artistRoutes.map((r): Route => (r[0] === "/related" ? ["/related", { data: ten }] : r));
    routes.unshift(["artist.gettoptags", { toptags: { "@attr": { artist: "Kizo" }, tag: [{ name: "Polish Trap", count: 80 }, { name: "Polish Hip Hop", count: 60 }] } }]);
    await enqueue(db, [{ ...kizo, input: { ...kizo.input, channelIds: [] } }], NOW);
    const before = db.rowsWritten();
    expect(await processOne(db, fakeFetch(routes), ENV, new Pacer(c.now, c.sleep), NOW)).toBe("done");
    const [a] = await db.all<{ tags: string; similar: string }>("SELECT tags, similar FROM artists");
    expect(JSON.parse(a.tags).length).toBe(4);
    expect(JSON.parse(a.similar).length).toBe(10);
    expect(db.rowsWritten() - before).toBeLessThanOrEqual(5);
  });

  it("storing 50 queued videos changes at most 55 rows", async () => {
    const db = sqliteDb();
    const c = clock();
    const ids = Array.from({ length: 50 }, (_, i) => `w${String(i).padStart(10, "0")}`);
    await videos(db, { ids }, { now: NOW, admin: true });
    const f = fakeFetch([["youtube/v3/videos", { items: ids.map((id) => ({ id, contentDetails: { duration: "PT3M" } })) }]]);
    const before = db.rowsWritten();
    expect(await processOne(db, f, ENV, new Pacer(c.now, c.sleep), NOW)).toBe("done");
    expect((await db.all("SELECT * FROM videos")).length).toBe(50);
    expect(await db.all("SELECT * FROM queue")).toEqual([]);
    expect(db.rowsWritten() - before).toBeLessThanOrEqual(55);
  });
});

describe("processOne: queue reads", () => {
  // D1 bills every row a query touches (5M a day free); with 47 000 queued items a
  // scan or a sort of the queue per pick would cap the queue at ~80 items a day
  it("picks the next item and the next 50 videos through the primary key, without scanning or sorting the queue", async () => {
    const db = sqliteDb();
    const c = clock();
    const items = Array.from({ length: 200 }, (_, i) => [
      { kind: "videos" as const, key: `b${i}`, input: [`v${String(i).padStart(10, "0")}`] },
      { kind: "track" as const, key: `a${i}|t`, input: { artistKey: `a${i}`, artistName: `A${i}`, title: "t" } },
    ]).flat();
    await enqueue(db, items, NOW);
    const f = fakeFetch([["youtube/v3/videos", { items: [] }], ["search/track", { data: [] }]]);
    await processOne(db, f, ENV, new Pacer(c.now, c.sleep), NOW);
    await processOne(db, f, { LASTFM_API_KEY: "k" }, new Pacer(c.now, c.sleep), NOW);
    expect(db.plans.length).toBeGreaterThan(0);
    for (const plan of db.plans) {
      expect(plan).not.toMatch(/SCAN queue|TEMP B-TREE/);
    }
  });
});

describe("enqueue", () => {
  it("keeps one row per kind and key", async () => {
    const db = sqliteDb();
    await enqueue(db, [kizo, kizo], NOW);
    await enqueue(db, [kizo], NOW);
    expect((await db.all("SELECT * FROM queue")).length).toBe(1);
  });
  it("keeps a queue size counter without counting rows", async () => {
    const db = sqliteDb();
    const c = clock();
    expect(await enqueue(db, [kizo, kizo], NOW)).toBe(1);
    expect(await enqueue(db, [kizo, { kind: "videos", key: "b1", input: ["v0000000001"] }], NOW)).toBe(1);
    expect(await queueSize(db)).toBe(2);
    await processOne(db, fakeFetch(artistRoutes), {}, new Pacer(c.now, c.sleep), NOW);
    expect(await queueSize(db)).toBe(1);
    await db.run("DELETE FROM usage");
    await cleanup(db, NOW, () => {});
    expect(await queueSize(db)).toBe(1);
  });
});

describe("write budget", () => {
  it("stops the queue at 90 000 rows written today, leaving the item queued", async () => {
    const db = sqliteDb();
    const c = clock();
    await enqueue(db, [kizo], NOW);
    await db.run("INSERT INTO usage VALUES (?, 'd1_rows_written', 90000)", utcDay(NOW));
    expect(await processOne(db, fakeFetch(artistRoutes), ENV, new Pacer(c.now, c.sleep), NOW)).toBe("limit");
    expect(await db.all("SELECT key FROM queue")).toEqual([{ key: "kizo" }]);
  });
});

describe("cleanup", () => {
  it("drops not-found rows older than 30 days", async () => {
    const db = sqliteDb();
    const day = 86_400_000;
    await db.run("INSERT INTO artists (key, name, status, checked_at) VALUES ('gone', 'Gone', 'not-found', ?), ('recent', 'Recent', 'not-found', ?), ('ok', 'Ok', 'ok', ?)", NOW - 31 * day, NOW - day, NOW - 400 * day);
    await db.run("INSERT INTO tracks (artist_key, title_key, title, status, checked_at) VALUES ('x', 'gone', 'Gone', 'not-found', ?)", NOW - 31 * day);
    await cleanup(db, NOW, () => {});
    expect((await db.all<{ key: string }>("SELECT key FROM artists ORDER BY key")).map((r) => r.key)).toEqual(["ok", "recent"]);
    expect(await db.all("SELECT * FROM tracks")).toEqual([]);
  });

  it("deletes video lengths older than 30 days and logs a 3-day limit streak", async () => {
    const db = sqliteDb();
    const day = 86_400_000;
    await db.run("INSERT INTO videos VALUES ('old00000000', 100, ?), ('new00000000', 100, ?)", NOW - 31 * day, NOW - 29 * day);
    for (const d of ["2026-12-04", "2026-12-05", "2026-12-06"]) await db.run("INSERT INTO usage VALUES (?, 'youtube_limit', 1)", d);
    const logs: string[] = [];
    await cleanup(db, NOW, (s) => logs.push(s));
    expect((await db.all<{ id: string }>("SELECT id FROM videos")).map((r) => r.id)).toEqual(["new00000000"]);
    const events = logs.map((l) => JSON.parse(l));
    expect(events.filter((e) => e.event === "limit-streak")).toEqual([{ event: "limit-streak", kind: "youtube", days: 3 }]);
    expect(events.find((e) => e.event === "d1-daily")).toMatchObject({ freeSizeMb: 500 });
  });
});

describe("cleanup: snapshot guard", () => {
  const day = 86_400_000;
  const stale = async (db: ReturnType<typeof sqliteDb>) => {
    const logs: string[] = [];
    await cleanup(db, NOW, (s) => logs.push(s));
    return logs.map((l) => JSON.parse(l)).filter((e) => e.event === "snapshot-stale");
  };

  it("logs snapshot-stale when an artist row without a pending MusicBrainz ask is older than 10 days", async () => {
    const db = sqliteDb();
    await db.run("INSERT INTO artists (key, name, status, checked_at) VALUES ('old', 'Old', 'ok', ?), ('new', 'New', 'ok', ?)", NOW - 11 * day, NOW - day);
    expect(await stale(db)).toEqual([{ event: "snapshot-stale", oldestDays: 11 }]);
  });

  it("stays quiet for rows waiting for MusicBrainz, for fresh rows, and right after a compaction", async () => {
    const db = sqliteDb();
    await db.run("INSERT INTO artists (key, name, status, checked_at) VALUES ('waits', 'Waits', 'ok', ?), ('new', 'New', 'ok', ?)", NOW - 20 * day, NOW - day);
    await db.run("INSERT INTO queue (kind, key, input, next_try) VALUES ('mb', 'waits', '{}', 0)");
    expect(await stale(db)).toEqual([]);
    // the decoy reserve and rows over the delete budget stay old in D1 after a compaction
    await db.run("DELETE FROM queue");
    await db.run("INSERT INTO usage VALUES (?, 'compacted', 1)", utcDay(NOW - 3 * day));
    expect(await stale(db)).toEqual([]);
  });
});

describe("kickAlarmAt", () => {
  it("starts the loop now unless an alarm is already about to fire", () => {
    expect(kickAlarmAt(null, NOW)).toBe(NOW);
    expect(kickAlarmAt(NOW + 200, NOW)).toBeNull(); // loop running
    expect(kickAlarmAt(NOW + 5 * 60_000, NOW)).toBe(NOW); // waiting for a later retry: new work must not wait
    expect(kickAlarmAt(NOW - 2 * 60_000, NOW)).toBe(NOW); // overdue: lost after a restart
  });
});
