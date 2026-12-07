import { describe, expect, it } from "vitest";
import type { Db } from "../db/db";
import { nextPacificMidnight, nextUtcMidnight, pacificDay, queueSize, utcDay } from "../queue/process";
import { sqliteDb } from "../test/sqlite";
import { artists } from "./artists";
import { known, knownAll } from "./known";
import { limitFor, recordReads, recordUsage } from "./limits";
import { tracks } from "./tracks";
import { videos } from "./videos";

const NOW = Date.parse("2026-12-06T20:00:00Z");
const DAY = 86_400_000;
const opts = { now: NOW, admin: false, version: "v1" };

const item = (i: number) => ({ key: `artist ${i}`, name: `Artist ${i}`, channelIds: [], sampleTitles: ["Song"] });
async function seedArtists(db: Db, n: number, status = "ok", checkedAt = NOW) {
  for (let i = 0; i < n; i++) {
    await db.run("INSERT INTO artists (key, name, image, fans, status, checked_at) VALUES (?, ?, 'img', 10, ?, ?)", `artist ${i}`, `Artist ${i}`, status, checkedAt);
  }
}
const queued = async (db: Db) => (await db.all("SELECT * FROM queue")).length;
type ArtistsBody = { done: { key: string }[]; pending: string[]; limit: unknown };

describe("POST /api/enrich/artists", () => {
  it("answers known artists at once and queues the rest", async () => {
    const db = sqliteDb();
    await seedArtists(db, 25);
    const body = { items: Array.from({ length: 50 }, (_, i) => item(i)) };
    const r = await artists(db, body, opts);
    expect(r.status).toBe(200);
    const res = r.body as { done: { key: string; image: string; status: string }[]; pending: string[]; retryAfterSec?: number; taxonomyVersion: string };
    expect(res.done.length).toBe(25);
    expect(res.done[0]).toMatchObject({ key: "artist 0", image: "img", status: "ok" });
    expect(res.pending.length).toBe(25);
    expect(res.retryAfterSec).toBeGreaterThan(0);
    expect(res.taxonomyVersion).toBe("v1");
    expect(await queued(db)).toBe(25);
    expect(r.enqueued).toBe(25);

    const again = await artists(db, body, opts);
    expect(again.enqueued).toBe(0);
    expect(again.wake).toBe(true); // a lost alarm must not strand the queue
    expect(await queued(db)).toBe(25);
    expect(await queueSize(db)).toBe(25);
  });

  it("caches the view in the artist's row and ignores a view of another taxonomy version", async () => {
    const db = sqliteDb();
    await seedArtists(db, 1);
    await db.run("UPDATE artists SET view = ?, view_version = 'v1'", JSON.stringify({ microgenres: [{ id: "stale", pl: "x", en: "x", weight: 1 }], scene: null, city: null, approximate: false }));
    const r = await artists(db, { items: [item(0)] }, { ...opts, version: "v2" });
    const done = (r.body as { done: { microgenres: { id: string }[] }[] }).done;
    expect(done[0].microgenres.map((m) => m.id)).not.toContain("stale");
    expect(await db.all("SELECT view_version FROM artists")).toEqual([{ view_version: "v2" }]);
  });

  it("uses the shared genre tables for a known artist", async () => {
    const db = sqliteDb();
    await db.run("INSERT INTO artists (key, name, status, checked_at) VALUES ('malik montana', 'Malik Montana', 'ok', ?)", NOW);
    const r = await artists(db, { items: [{ key: "malik montana", name: "Malik Montana", channelIds: [], sampleTitles: [] }] }, opts);
    expect((r.body as { done: { city: string }[] }).done[0].city).toBe("warsaw");
  });

  it("asks again about an artist not found more than 30 days ago", async () => {
    const db = sqliteDb();
    await seedArtists(db, 1, "not-found", NOW - 31 * DAY);
    const r = await artists(db, { items: [item(0)] }, opts);
    expect((r.body as { pending: string[] }).pending).toEqual(["artist 0"]);
    expect(await queued(db)).toBe(1);
  });

  it("re-checks a stale artist under its stored name when asked by bare key", async () => {
    const db = sqliteDb();
    await seedArtists(db, 1, "not-found", NOW - 31 * DAY);
    await artists(db, { items: [{ key: "artist 0", name: "artist 0", channelIds: [], sampleTitles: [] }] }, opts);
    const [row] = await db.all<{ input: string }>("SELECT input FROM queue");
    expect(JSON.parse(row.input).name).toBe("Artist 0");
  });

  it("refuses a batch over 50 without the admin token", async () => {
    const db = sqliteDb();
    const body = { items: Array.from({ length: 51 }, (_, i) => item(i)) };
    expect((await artists(db, body, opts)).status).toBe(413);
    expect((await artists(db, body, { ...opts, admin: true })).status).toBe(200);
  });

  it("rejects a name over 200 characters", async () => {
    const r = await artists(sqliteDb(), { items: [{ ...item(0), name: "x".repeat(201) }] }, opts);
    expect(r.status).toBe(400);
  });

  it("rejects more than 3 sample titles and a malformed body", async () => {
    expect((await artists(sqliteDb(), { items: [{ ...item(0), sampleTitles: ["a", "b", "c", "d"] }] }, opts)).status).toBe(400);
    expect((await artists(sqliteDb(), { nope: 1 }, opts)).status).toBe(400);
    expect((await artists(sqliteDb(), null, opts)).status).toBe(400);
  });

  it("stops queueing at 20 000 waiting items", async () => {
    const db = sqliteDb();
    await db.run("INSERT INTO usage VALUES ('-', 'queue_size', 20000)");
    const r = await artists(db, { items: [item(0)] }, opts);
    expect((r.body as { pending: string[]; retryAfterSec: number }).pending).toEqual(["artist 0"]);
    expect((r.body as { retryAfterSec: number }).retryAfterSec).toBeGreaterThan(0);
    expect(await queued(db)).toBe(0);
  });

  it("lets the admin seed past the 20 000 cap", async () => {
    const db = sqliteDb();
    await db.run("INSERT INTO usage VALUES ('-', 'queue_size', 20000)");
    await artists(db, { items: [item(0)] }, { ...opts, admin: true });
    expect(await queued(db)).toBe(1);
  });

  it("over the D1 read budget answers with a Cloudflare limit and touches nothing", async () => {
    const db = sqliteDb();
    await db.run("INSERT INTO usage VALUES (?, 'd1_rows_read', 4500001)", utcDay(NOW));
    const r = await artists(db, { items: [item(0)] }, opts);
    const res = r.body as { limit: { kind: string; resetsAt: string }; done: unknown[] };
    expect(res.limit).toEqual({ kind: "cloudflare", resetsAt: new Date(nextUtcMidnight(NOW)).toISOString() });
    expect(res.done).toEqual([]);
    expect(await queued(db)).toBe(0);
  });
});

describe("POST /api/enrich/tracks", () => {
  it("answers known tracks by artist and cleaned title, queues the rest", async () => {
    const db = sqliteDb();
    await db.run(
      "INSERT INTO tracks (artist_key, title_key, title, album, cover, duration_sec, release_year, guests, status, checked_at) VALUES ('kizo', 'hot', 'Hot', 'Album', 'c.jpg', 180, 2019, '[\"Bedoes\"]', 'ok', ?)",
      NOW
    );
    const r = await tracks(db, { items: [
      { artistKey: "kizo", artistName: "Kizo", title: "Hot (Official Video)" },
      { artistKey: "kizo", artistName: "Kizo", title: "Cold" },
    ] }, opts);
    const res = r.body as { done: unknown[]; pending: string[] };
    expect(res.done).toEqual([{ artistKey: "kizo", title: "Hot (Official Video)", album: "Album", cover: "c.jpg", durationSec: 180, year: 2019, guests: ["Bedoes"], status: "ok" }]);
    expect(res.pending.length).toBe(1);
    expect(await queued(db)).toBe(1);
  });

  it("answers an admin batch of 1 000 tracks in well under 1 000 queries (Workers cap per request)", async () => {
    const base = sqliteDb();
    for (let i = 0; i < 500; i++) {
      await base.run(
        "INSERT INTO tracks (artist_key, title_key, title, album, cover, duration_sec, release_year, guests, status, checked_at) VALUES (?, 'song', 'Song', NULL, 'c.jpg', 180, 2019, '[]', 'ok', ?)",
        `artist ${i}`, NOW
      );
    }
    let calls = 0;
    const db: Db = { ...base, all: (...a) => (calls++, base.all(...a)), run: (...a) => (calls++, base.run(...a)), batch: (s) => (calls++, base.batch(s)) };
    const items = Array.from({ length: 1000 }, (_, i) => ({ artistKey: `artist ${i}`, artistName: `Artist ${i}`, title: "Song" }));
    const r = await tracks(db, { items }, { ...opts, admin: true });
    const res = r.body as { done: { artistKey: string; title: string; cover: string }[]; pending: string[] };
    expect(res.done.length).toBe(500);
    expect(res.done[0]).toMatchObject({ artistKey: "artist 0", title: "Song", cover: "c.jpg" });
    expect(res.pending.length).toBe(500);
    expect(await queued(base)).toBe(500);
    expect(calls).toBeLessThan(100);
  });
});

describe("POST /api/enrich/videos", () => {
  const id = (n: number) => `vid${String(n).padStart(8, "0")}`;
  it("answers fresh lengths, re-queues lengths older than 30 days", async () => {
    const db = sqliteDb();
    await db.run("INSERT INTO videos VALUES (?, 200, ?), (?, 300, ?)", id(1), NOW - DAY, id(2), NOW - 31 * DAY);
    const r = await videos(db, { ids: [id(1), id(2), id(3)] }, opts);
    const res = r.body as { durations: Record<string, unknown>; pending: string[] };
    expect(res.durations).toEqual({ [id(1)]: { sec: 200, source: "youtube" } });
    expect(res.pending.sort()).toEqual([id(2), id(3)]);
    // one queue row holds up to 50 ids (schema 0002)
    expect(await db.all("SELECT kind, input FROM queue")).toEqual([{ kind: "videos", input: JSON.stringify([id(2), id(3)]) }]);
    await videos(db, { ids: [id(3), id(4)] }, opts);
    expect(await db.all("SELECT input FROM queue ORDER BY input")).toEqual([{ input: JSON.stringify([id(2), id(3)]) }, { input: JSON.stringify([id(4)]) }]);
  });

  it("reads the queued video ids at most once per request, and not at all when nothing will be queued", async () => {
    const db = sqliteDb();
    const ids = Array.from({ length: 500 }, (_, i) => id(i));
    await videos(db, { ids: ids.slice(0, 150) }, { ...opts, admin: true });
    const reads = () => db.plans.filter((p) => p.includes("json_each")).length;
    const before = reads();
    await videos(db, { ids }, { ...opts, admin: true });
    expect(reads() - before).toBe(1);
    expect((await db.all("SELECT * FROM queue")).length).toBe(10);
    const paused = reads();
    await videos(db, { ids: [id(600)] }, { ...opts, paused: true });
    expect(reads()).toBe(paused);
  });

  it("reports the YouTube limit with Pacific midnight, keeping known lengths", async () => {
    const db = sqliteDb();
    await db.run("INSERT INTO videos VALUES (?, 200, ?)", id(1), NOW);
    await db.run("INSERT INTO usage VALUES (?, 'youtube_limit', 1)", pacificDay(NOW));
    const r = await videos(db, { ids: [id(1), id(2)] }, opts);
    const res = r.body as { durations: Record<string, unknown>; pending: string[]; limit: { kind: string; resetsAt: string } };
    expect(res.limit).toEqual({ kind: "youtube", resetsAt: new Date(nextPacificMidnight(NOW)).toISOString() });
    expect(res.limit.resetsAt).toBe("2026-12-07T08:00:00.000Z");
    expect(Object.keys(res.durations)).toEqual([id(1)]);
    expect(res.pending).toEqual([id(2)]);
  });

  it("rejects a malformed video id and more than 500 ids", async () => {
    expect((await videos(sqliteDb(), { ids: ["abc"] }, opts)).status).toBe(400);
    expect((await videos(sqliteDb(), { ids: Array.from({ length: 501 }, (_, i) => id(i)) }, opts)).status).toBe(413);
  });
});

describe("GET /api/enrich/known", () => {
  it("lists keys and ids only, never genres, cities or photos", async () => {
    const db = sqliteDb();
    await seedArtists(db, 2);
    await db.run("UPDATE artists SET view = '{\"city\":\"warsaw\"}', view_version = 'v1' WHERE key = 'artist 0'");
    await db.run("INSERT INTO channels VALUES ('UCx', 'artist 0')");
    await db.run("INSERT INTO videos VALUES ('vid00000001', 200, ?)", NOW);
    await db.run("INSERT INTO queue (kind, key, input, next_try) VALUES ('artist', 'queued one', '{}', 0), ('videos', 'b1', '[\"vid00000002\"]', 0), ('track', 'kizo|cold', '{}', 0)");
    await db.run("INSERT INTO tracks (artist_key, title_key, title, status, checked_at) VALUES ('kizo', 'hot', 'Hot', 'ok', 0)");
    const r = await known(db, null, opts);
    expect(r.body).toEqual({
      taxonomyVersion: "v1",
      parts: 1,
      artists: ["artist 0", "artist 1", "queued one"],
      videos: ["vid00000001", "vid00000002"],
      channels: ["UCx"],
      tracks: ["kizo|cold", "kizo|hot"],
    });
    const text = JSON.stringify(r.body);
    for (const word of ["microgenres", "city", "image", "warsaw"]) expect(text).not.toContain(word);
  });

  it("splits into parts by the first hex digit of SHA-1 above the size cap", async () => {
    const db = sqliteDb();
    await seedArtists(db, 40);
    const first = (await known(db, null, { ...opts, maxBytes: 100 })).body as { parts: number; artists: string[] };
    expect(first).toMatchObject({ parts: 16, artists: [], tracks: [] });
    const all: string[] = [];
    for (let p = 0; p < 16; p++) all.push(...((await known(db, p, { ...opts, maxBytes: 100 })).body as { artists: string[] }).artists);
    expect(all.sort()).toEqual(Array.from({ length: 40 }, (_, i) => `artist ${i}`).sort());
  });
});

describe("knownAll", () => {
  it("builds the index and all 16 parts from a single read of the tables", async () => {
    const db = sqliteDb();
    await seedArtists(db, 40);
    const before = db.rowsRead();
    const all = await knownAll(db, { ...opts, maxBytes: 100 });
    const oneRead = db.rowsRead() - before;
    expect(Object.keys(all).length).toBe(17);
    expect(all[""]).toMatchObject({ parts: 16, artists: [] });
    const keys = Array.from({ length: 16 }, (_, p) => all[String(p)].artists).flat();
    expect(keys.sort()).toEqual(Array.from({ length: 40 }, (_, i) => `artist ${i}`).sort());
    expect(oneRead).toBeLessThanOrEqual(40 + 5);
  });
});

describe("write budget", () => {
  it("counts rows written per UTC day", async () => {
    const db = sqliteDb();
    await seedArtists(db, 3);
    await recordUsage(db, NOW);
    const [row] = await db.all<{ value: number }>("SELECT value FROM usage WHERE day = ? AND metric = 'd1_rows_written'", utcDay(NOW));
    expect(row.value).toBeGreaterThanOrEqual(3);
  });

  it("above 95 000 rows written answers from memory but writes nothing and reports the limit", async () => {
    const db = sqliteDb();
    await seedArtists(db, 1);
    await db.run("INSERT INTO usage VALUES (?, 'd1_rows_written', 95000)", utcDay(NOW));
    const r = await artists(db, { items: [item(0), item(1)] }, opts);
    const res = r.body as ArtistsBody;
    expect(res.done.map((d) => d.key)).toEqual(["artist 0"]);
    expect(res.pending).toEqual(["artist 1"]);
    expect(res.limit).toEqual({ kind: "cloudflare", resetsAt: new Date(nextUtcMidnight(NOW)).toISOString() });
    expect(await queued(db)).toBe(0);
    expect(await db.all("SELECT key FROM artists WHERE view IS NOT NULL")).toEqual([]);
    const v = await videos(db, { ids: ["vid00000009"] }, opts);
    expect((v.body as { limit: unknown }).limit).toMatchObject({ kind: "cloudflare" });
    expect(await queued(db)).toBe(0);
  });
});

describe("queue paused (QUEUE_PAUSED=1)", () => {
  it("answers what D1 knows, queues nothing and reports the limit until 00:00 UTC, for artists, tracks and videos", async () => {
    const db = sqliteDb();
    await seedArtists(db, 1);
    const paused = { ...opts, paused: true };
    const res = (await artists(db, { items: [item(0), item(1)] }, paused)).body as ArtistsBody;
    expect(res.done.map((d) => d.key)).toEqual(["artist 0"]);
    expect(res.pending).toEqual(["artist 1"]);
    expect(res.limit).toEqual({ kind: "cloudflare", resetsAt: new Date(nextUtcMidnight(NOW)).toISOString() });
    const t = (await tracks(db, { items: [{ artistKey: "kizo", artistName: "Kizo", title: "Cold" }] }, paused)).body as { limit: unknown };
    expect(t.limit).toMatchObject({ kind: "cloudflare" });
    const v = (await videos(db, { ids: ["vid00000009"] }, paused)).body as { limit: unknown };
    expect(v.limit).toMatchObject({ kind: "cloudflare" });
    expect(await queued(db)).toBe(0);
  });
});

describe("limits", () => {
  it("records rows read per UTC day and trips the Cloudflare limit above 4.5 M", async () => {
    const db = sqliteDb();
    expect(await limitFor(db, NOW)).toBeNull();
    await recordReads(db, NOW, 4_500_001);
    expect(await limitFor(db, NOW)).toEqual({ kind: "cloudflare", resetsAt: new Date(nextUtcMidnight(NOW)).toISOString() });
  });
});
