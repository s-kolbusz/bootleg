import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sqliteDb } from "../worker/test/sqlite";
import { TAXONOMY_VERSION } from "../worker/taxonomy/data";
import { partOf, partPath, weekFloor, type Manifest } from "../src/lib/enrich/snapshotFormat";
import { buildSnapshot, main } from "./memory-build";
import { memoryPath, withLock } from "./memoryPath";

const NOW = Date.parse("2026-12-09T15:00:00Z");
const DAY = 86_400_000;
const tmp = () => mkdtempSync(join(tmpdir(), "memory-build-"));
const read = (dir: string, rel: string) => JSON.parse(readFileSync(join(dir, rel.replace(/^memory\//, "")), "utf8"));

async function seeded(path = ":memory:") {
  const db = sqliteDb(path, { plans: false });
  await db.run("INSERT INTO artists (key, name, image, fans, status, checked_at) VALUES ('kizo', 'Kizo', 'img', 10, 'ok', ?)", NOW - 3 * DAY);
  await db.run("UPDATE artists SET tags = ? WHERE key = 'kizo'", JSON.stringify([["lastfm", "polish hip hop", 0.8], ["musicbrainz", "trap", 1]]));
  await db.run("INSERT INTO artists (key, name, status, checked_at) VALUES ('nikt', 'Nikt', 'not-found', ?)", NOW - DAY);
  await db.run("INSERT INTO tracks (artist_key, title_key, title, album, cover, duration_sec, release_year, guests, status, checked_at) VALUES ('kizo', 'hot', 'Hot', 'A', 'c', 180, 2020, '[\"X\"]', 'ok', ?)", NOW - DAY);
  await db.run("INSERT INTO videos VALUES ('new00000000', 200, ?), ('old00000000', 300, ?)", NOW - 2 * DAY, NOW - 17 * DAY);
  await db.run("INSERT INTO queue (kind, key, input, next_try) VALUES ('artist', 'secret', '{}', 0)");
  await db.run("INSERT INTO usage VALUES ('2026-12-09', 'd1_rows_written', 5)");
  return db;
}

describe("weekFloor", () => {
  it("rounds down to Monday 00:00 UTC", () => {
    expect(weekFloor(Date.parse("2026-12-09T15:00:00Z"))).toBe(Date.parse("2026-12-07T00:00:00Z"));
    expect(weekFloor(Date.parse("2026-12-07T00:00:00Z"))).toBe(Date.parse("2026-12-07T00:00:00Z"));
    expect(weekFloor(Date.parse("2026-12-06T23:59:59Z"))).toBe(Date.parse("2026-11-30T00:00:00Z"));
  });
});

describe("buildSnapshot", () => {
  it("writes a manifest and exactly 48 parts, keyed by the SHA-1 part of the key", async () => {
    const db = await seeded();
    const out = tmp();
    const m = await buildSnapshot(db, out, NOW);
    expect(m.taxonomyVersion).toBe(TAXONOMY_VERSION);
    expect(m.counts).toEqual({ artists: 2, tracks: 1, videos: 1 });
    expect(read(out, "current.json")).toEqual(m);
    expect(readdirSync(join(out, "parts")).length).toBe(48);

    const kizo = read(out, partPath("a", await partOf("kizo")))["kizo"];
    expect(kizo).toMatchObject({ name: "Kizo", image: "img", fans: 10, status: "ok", checkedAt: weekFloor(NOW - 3 * DAY) });
    expect(kizo.microgenres.length).toBeGreaterThan(0);
    expect(kizo.key).toBeUndefined();
    expect(read(out, partPath("a", await partOf("nikt")))["nikt"].status).toBe("not-found");

    const hot = read(out, partPath("t", await partOf("kizo|hot")))["kizo|hot"];
    expect(hot).toEqual({ album: "A", cover: "c", durationSec: 180, year: 2020, guests: ["X"], status: "ok", checkedAt: weekFloor(NOW - DAY) });

    expect(read(out, partPath("v", await partOf("new00000000")))["new00000000"]).toEqual([200, weekFloor(NOW - 2 * DAY)]);
    expect(read(out, partPath("v", await partOf("old00000000")))["old00000000"]).toBeUndefined();

    const empty = readdirSync(join(out, "parts")).filter((f) => readFileSync(join(out, "parts", f), "utf8") === "{}");
    expect(empty.length).toBeGreaterThan(40);
    const all = readdirSync(join(out, "parts")).map((f) => readFileSync(join(out, "parts", f), "utf8")).join("");
    expect(all).not.toContain("secret");
    expect(all).not.toContain("d1_rows_written");
  });

  it("gives the same id for the same memory and clears the output folder", async () => {
    const db = await seeded();
    const out = tmp();
    writeFileSync(join(out, "stale.json"), "{}");
    const a = await buildSnapshot(db, out, NOW);
    const b = await buildSnapshot(db, tmp(), NOW + DAY);
    expect(a.id).toMatch(/^[0-9a-f]{12}$/);
    expect(b.id).toBe(a.id);
    expect(existsSync(join(out, "stale.json"))).toBe(false);
    await db.run("UPDATE artists SET fans = 11 WHERE key = 'kizo'");
    expect((await buildSnapshot(db, tmp(), NOW)).id).not.toBe(a.id);
  });

  it("computes views afresh, ignoring and keeping a cached view", async () => {
    const db = await seeded();
    const stale = JSON.stringify({ microgenres: [{ id: "stale", pl: "x", en: "x", weight: 1 }], scene: null, city: null, approximate: false });
    await db.run("UPDATE artists SET view = ?, view_version = ? WHERE key = 'kizo'", stale, TAXONOMY_VERSION);
    const out = tmp();
    await buildSnapshot(db, out, NOW);
    const kizo = read(out, partPath("a", await partOf("kizo")))["kizo"];
    expect(kizo.microgenres.map((g: { id: string }) => g.id)).not.toContain("stale");
    expect(await db.all("SELECT view FROM artists WHERE key = 'kizo'")).toEqual([{ view: stale }]);
  });
});

describe("memory:build CLI", () => {
  const quiet = () => {
    const lines: string[] = [];
    return { lines, log: (s: string) => void lines.push(s) };
  };
  async function bigDb(n: number) {
    const path = join(tmp(), "memory.sqlite");
    const db = sqliteDb(path, { plans: false });
    db.exec(`INSERT INTO artists (key, name, status, checked_at) VALUES ${Array.from({ length: n }, (_, i) => `('a${i}', 'A${i}', 'not-found', ${NOW})`).join(",")}`);
    return path;
  }

  it("refuses a missing database without creating it", async () => {
    const path = join(tmp(), "nope.sqlite");
    const q = quiet();
    expect(await main(["--db", path, "--out", tmp()], { live: async () => null, log: q.log, now: NOW })).toBe(1);
    expect(q.lines.join("\n")).toContain(`brak pamięci ${path}`);
    expect(existsSync(path)).toBe(false);
  });

  it("refuses fewer than 1000 artists", async () => {
    const q = quiet();
    expect(await main(["--db", await bigDb(10), "--out", tmp()], { live: async () => null, log: q.log, now: NOW })).toBe(1);
    expect(q.lines.join("\n")).toContain("za mało wykonawców");
  });

  it("refuses a memory over 10% smaller than the live one unless --force", async () => {
    const path = await bigDb(1000);
    const live: Manifest = { id: "x", taxonomyVersion: TAXONOMY_VERSION, builtAt: 0, counts: { artists: 1200, tracks: 0, videos: 0 } };
    const q = quiet();
    const out = tmp();
    expect(await main(["--db", path, "--out", out], { live: async () => live, log: q.log, now: NOW })).toBe(1);
    expect(existsSync(join(out, "current.json"))).toBe(false);
    expect(await main(["--db", path, "--out", out, "--force"], { live: async () => live, log: q.log, now: NOW })).toBe(0);
    expect(read(out, "current.json").counts.artists).toBe(1000);
    expect(q.lines.join("\n")).toMatch(/gzip/);
  });
});

describe("generation", () => {
  async function memory(generation: number | null) {
    const path = join(tmp(), "memory.sqlite");
    const db = sqliteDb(path, { plans: false });
    db.exec(`INSERT INTO artists (key, name, status, checked_at) VALUES ${Array.from({ length: 1000 }, (_, i) => `('a${i}', 'A${i}', 'not-found', ${NOW})`).join(",")}`);
    if (generation !== null) db.exec(`CREATE TABLE meta (key TEXT PRIMARY KEY, value); INSERT INTO meta VALUES ('generation', ${generation})`);
    return path;
  }
  const live = (generation?: number): Manifest => ({ id: "x", taxonomyVersion: TAXONOMY_VERSION, builtAt: 0, counts: { artists: 1000, tracks: 0, videos: 0 }, ...(generation === undefined ? {} : { generation }) });

  it("writes the local memory's generation into the manifest (0 when it has none)", async () => {
    const out = tmp();
    expect(await main(["--db", await memory(7), "--out", out], { live: async () => null, log: () => {}, now: NOW })).toBe(0);
    expect(read(out, "current.json").generation).toBe(7);
    expect(await buildSnapshot(sqliteDb(await memory(null), { plans: false }), out, NOW)).toMatchObject({ generation: 0 });
  });

  it("refuses an older memory than the live one unless --force, and allows a live manifest without a generation", async () => {
    const path = await memory(3);
    const lines: string[] = [];
    const run = (m: Manifest, force = false) => main(["--db", path, "--out", tmp(), ...(force ? ["--force"] : [])], { live: async () => m, log: (s) => void lines.push(s), now: NOW });
    expect(await run(live(4))).toBe(1);
    expect(lines.join("\n")).toMatch(/starsza/);
    expect(await run(live(4), true)).toBe(0);
    expect(await run(live(3))).toBe(0);
    expect(await run(live())).toBe(0);
  });
});

describe("memoryPath and withLock", () => {
  it("takes --db, then BOOTLEG_MEMORY, then the default", () => {
    expect(memoryPath(["--db", "/x.sqlite"], { BOOTLEG_MEMORY: "/y.sqlite" }, "/home")).toBe("/x.sqlite");
    expect(memoryPath([], { BOOTLEG_MEMORY: "/y.sqlite" }, "/home")).toBe("/y.sqlite");
    expect(memoryPath([], {}, "/home")).toBe("/home/.local/share/bootleg/memory.sqlite");
  });

  it("refuses a lock held by a live process and takes over a dead one", async () => {
    const dir = tmp();
    const db = join(dir, "memory.sqlite");
    writeFileSync(join(dir, "memory.lock"), String(process.pid));
    await expect(withLock(db, async () => 1)).rejects.toThrow(/memory.lock/);
    writeFileSync(join(dir, "memory.lock"), "999999");
    expect(await withLock(db, async () => readFileSync(join(dir, "memory.lock"), "utf8"))).toBe(String(process.pid));
    expect(existsSync(join(dir, "memory.lock"))).toBe(false);
  });

  it("lets a child of the lock holder in (memory:build inside memory:compact's deploy) and leaves the lock to it", async () => {
    const dir = tmp();
    const db = join(dir, "memory.sqlite");
    writeFileSync(join(dir, "memory.lock"), "4242");
    expect(await withLock(db, async () => "in", { BOOTLEG_LOCK_HOLDER: "4242" })).toBe("in");
    expect(readFileSync(join(dir, "memory.lock"), "utf8")).toBe("4242");
  });
});
