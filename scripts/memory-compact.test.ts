import { existsSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sqliteDb } from "../worker/test/sqlite";
import { backupMemory, compact, deleteSql, main, migrationNames, type CompactOpts } from "./memory-compact";

const NOW = Date.parse("2026-12-07T03:00:00Z");
const DAY = 86_400_000;
const MIN = 60_000;
type T = ReturnType<typeof sqliteDb>;

const NO_RESERVE = { artists: 0, tracks: 0, videos: 0 };
function opts(remote: T, o: Partial<CompactOpts> = {}): CompactOpts {
  return { deploy: async () => {}, deleteRemote: async (sql) => remote.exec(sql), backup: async () => {}, writtenToday: 0, now: NOW, ...o };
}
const col = async (db: T, sql: string) => (await db.all<{ k: string }>(sql)).map((r) => r.k);
const count = async (db: T, table: string) => (await db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`))[0].n;

async function kizo(db: T, checkedAt = NOW - DAY) {
  await db.run(
    "INSERT INTO artists (key, name, status, checked_at, tags, similar, view, view_version) VALUES ('kizo', 'Kizo', 'ok', ?, ?, ?, '{}', 'v1')",
    checkedAt,
    JSON.stringify([["lastfm", "trap", 0.8]]),
    JSON.stringify([["bedoes", "Bedoes"]])
  );
  await db.run("INSERT INTO channels VALUES ('UCkizo', 'kizo')");
}

describe("compact", () => {
  it("moves an artist with its tags, similar artists and channel, a track and a video to the local memory and deletes them from D1", async () => {
    const remote = sqliteDb();
    const local = sqliteDb();
    await kizo(remote);
    await remote.run("INSERT INTO tracks (artist_key, title_key, title, status, checked_at) VALUES ('kizo', 'hot', 'Hot', 'ok', ?)", NOW - DAY);
    await remote.run("INSERT INTO videos VALUES ('v0000000001', 200, ?)", NOW - 2 * DAY);
    const r = await compact(remote, local, { ...opts(remote), reserve: NO_RESERVE });
    expect(r.moved).toEqual({ artists: 1, tracks: 1, videos: 1, channels: 1 });
    expect(await col(local, "SELECT key AS k FROM artists")).toEqual(["kizo"]);
    expect(await col(local, "SELECT j.value ->> 1 AS k FROM artists, json_each(artists.tags) j")).toEqual(["trap"]);
    expect(await col(local, "SELECT j.value ->> 0 AS k FROM artists, json_each(artists.similar) j")).toEqual(["bedoes"]);
    expect(await col(local, "SELECT channel_id AS k FROM channels")).toEqual(["UCkizo"]);
    expect(await col(local, "SELECT title AS k FROM tracks")).toEqual(["Hot"]);
    expect(await col(local, "SELECT id AS k FROM videos")).toEqual(["v0000000001"]);
    for (const t of ["artists", "channels", "tracks", "videos"]) expect(await count(remote, t), t).toBe(0);
    expect(await remote.all("SELECT metric FROM usage WHERE metric = 'compacted'")).toEqual([{ metric: "compacted" }]);
  });

  it("adds its own deletes and the export's reads to today's usage, so the Worker's budget sees them", async () => {
    const remote = sqliteDb();
    const local = sqliteDb();
    await kizo(remote);
    await remote.run("INSERT INTO tracks (artist_key, title_key, title, status, checked_at) VALUES ('kizo', 'hot', 'Hot', 'ok', ?)", NOW - DAY);
    await remote.run("INSERT INTO usage VALUES ('2026-12-07', 'd1_rows_written', 100), ('2026-12-07', 'd1_rows_read', 1000), ('2026-12-07', 'compacted', 1)");
    await compact(remote, local, { ...opts(remote), reserve: NO_RESERVE, writtenToday: 100 });
    const u = Object.fromEntries((await remote.all<{ metric: string; value: number }>("SELECT metric, value FROM usage WHERE day = '2026-12-07'")).map((r) => [r.metric, r.value]));
    // artist + channel + track = 3 rows (tags, similar and view live in the artist row), the compacted mark and the two usage rows: 6 rows, 2 writes each
    expect(u.d1_rows_written).toBe(100 + 12);
    // the export read every row: 3 data rows and 3 usage rows
    expect(u.d1_rows_read).toBe(1000 + 6);
    expect(u.compacted).toBe(2);
  });

  it("leaves rows newer than the cutoff in D1 and out of the local memory", async () => {
    const remote = sqliteDb();
    const local = sqliteDb();
    await kizo(remote, NOW - 5 * MIN);
    await remote.run("INSERT INTO tracks (artist_key, title_key, title, status, checked_at) VALUES ('kizo', 'hot', 'Hot', 'ok', ?)", NOW - MIN);
    await compact(remote, local, { ...opts(remote), reserve: NO_RESERVE });
    expect(await count(local, "artists")).toBe(0);
    expect(await count(local, "tracks")).toBe(0);
    expect(await count(remote, "artists")).toBe(1);
    expect(await count(remote, "tracks")).toBe(1);
  });

  it("neither moves nor deletes an artist waiting for its MusicBrainz follow-up", async () => {
    const remote = sqliteDb();
    const local = sqliteDb();
    await kizo(remote);
    await remote.run("INSERT INTO queue (kind, key, input, next_try) VALUES ('mb', 'kizo', '{}', 0)");
    await compact(remote, local, { ...opts(remote), reserve: NO_RESERVE });
    expect(await count(local, "artists")).toBe(0);
    expect(await count(remote, "artists")).toBe(1);
  });

  it("touches nothing in D1 when the deploy fails, and a second run finishes without duplicates", async () => {
    const remote = sqliteDb();
    const local = sqliteDb();
    await kizo(remote);
    await expect(compact(remote, local, { ...opts(remote), reserve: NO_RESERVE, deploy: async () => { throw new Error("deploy failed"); } })).rejects.toThrow("deploy failed");
    expect(await count(remote, "artists")).toBe(1);
    expect(await count(remote, "usage")).toBe(0);
    await compact(remote, local, { ...opts(remote), reserve: NO_RESERVE });
    expect(await count(remote, "artists")).toBe(0);
    expect(await count(local, "artists")).toBe(1);
    expect(await count(local, "channels")).toBe(1);
  });

  it("replaces the tags of an artist already in the local memory and drops its cached view", async () => {
    const remote = sqliteDb();
    const local = sqliteDb();
    await local.run("INSERT INTO artists (key, name, status, checked_at, tags, view, view_version) VALUES ('kizo', 'Kizo', 'ok', ?, ?, '{\"old\":1}', 'v0')", NOW - 30 * DAY, JSON.stringify([["lastfm", "old tag", 1]]));
    await kizo(remote);
    await compact(remote, local, { ...opts(remote), reserve: NO_RESERVE });
    expect(await col(local, "SELECT j.value ->> 1 AS k FROM artists, json_each(artists.tags) j")).toEqual(["trap"]);
    expect(await col(local, "SELECT view AS k FROM artists")).not.toContain('{"old":1}');
    expect((await local.all<{ checked_at: number }>("SELECT checked_at FROM artists"))[0].checked_at).toBe(NOW - DAY);
  });

  it("deletes at most the rows the day's write budget leaves (row + its index)", async () => {
    const remote = sqliteDb();
    const local = sqliteDb();
    remote.exec(`INSERT INTO artists (key, name, status, checked_at) VALUES ${Array.from({ length: 600 }, (_, i) => `('a${i}', 'A', 'ok', ${NOW - DAY})`).join(",")}`);
    await compact(remote, local, { ...opts(remote), reserve: NO_RESERVE, writtenToday: 79_000 });
    const removed = 600 - (await count(remote, "artists"));
    expect(removed * 2).toBeLessThanOrEqual(1000);
    expect(removed).toBeGreaterThan(400);
    expect(await count(local, "artists")).toBe(600);
  });

  it("keeps a decoy reserve of min(2000, moved) artists in D1", async () => {
    const remote = sqliteDb();
    const local = sqliteDb();
    remote.exec(`INSERT INTO artists (key, name, status, checked_at) VALUES ${Array.from({ length: 2500 }, (_, i) => `('a${i}', 'A', 'ok', ${NOW - DAY})`).join(",")}`);
    const r = await compact(remote, local, opts(remote));
    expect(await count(remote, "artists")).toBe(2000);
    expect(r.reserve.artists).toBe(2000);
    // the reserve is moved again next time and may be deleted then: it is drawn from all moved rows
    const again = await compact(remote, local, opts(remote));
    expect(again.moved.artists).toBe(2000);
    expect(await count(remote, "artists")).toBe(2000);
    const small = sqliteDb();
    await kizo(small);
    await compact(small, sqliteDb(), opts(small));
    expect(await count(small, "artists")).toBe(1);
  });

  it("keeps the same reserve week after week: the keys with the smallest SHA-1", async () => {
    const sha = (k: string) => createHash("sha1").update(k).digest("hex");
    const remote = sqliteDb();
    const local = sqliteDb();
    const keys = Array.from({ length: 10 }, (_, i) => `a${i}`);
    const insert = (ks: string[]) => remote.exec(`INSERT INTO artists (key, name, status, checked_at) VALUES ${ks.map((k) => `('${k}', 'A', 'ok', ${NOW - DAY})`).join(",")}`);
    insert(keys);
    const reserve = { artists: 5, tracks: 0, videos: 0 };
    await compact(remote, local, { ...opts(remote), reserve });
    const first = (await col(remote, "SELECT key AS k FROM artists ORDER BY key")).sort();
    expect(first).toEqual([...keys].sort((a, b) => sha(a).localeCompare(sha(b))).slice(0, 5).sort());
    // a week later new rows arrive that hash above the reserve: the reserve stays, the new rows go
    const top = sha(first.reduce((a, b) => (sha(a) > sha(b) ? a : b)));
    const fresh = Array.from({ length: 200 }, (_, i) => `n${i}`).filter((k) => sha(k) > top).slice(0, 3);
    insert(fresh);
    await compact(remote, local, { ...opts(remote), reserve, now: NOW + 7 * DAY });
    expect((await col(remote, "SELECT key AS k FROM artists ORDER BY key")).sort()).toEqual(first);
  });

  it("raises the local memory's generation before each deploy", async () => {
    const remote = sqliteDb();
    const local = sqliteDb();
    const seen: number[] = [];
    const deploy = async () => void seen.push((await local.all<{ value: number }>("SELECT value FROM meta WHERE key = 'generation'"))[0].value);
    await compact(remote, local, { ...opts(remote), deploy });
    await compact(remote, local, { ...opts(remote), deploy });
    expect(seen).toEqual([1, 2]);
  });

  it("drops videos older than 30 days from the local memory before the backup", async () => {
    const remote = sqliteDb();
    const local = sqliteDb();
    await local.run("INSERT INTO videos VALUES ('old00000000', 100, ?), ('new00000000', 100, ?)", NOW - 31 * DAY, NOW - 3 * DAY);
    let atBackup: string[] = [];
    await compact(remote, local, { ...opts(remote), backup: async () => void (atBackup = await col(local, "SELECT id AS k FROM videos ORDER BY id")) });
    expect(atBackup).toEqual(["new00000000"]);
  });

  it("moves only videos fetched in the last 16 days", async () => {
    const remote = sqliteDb();
    const local = sqliteDb();
    await remote.run("INSERT INTO videos VALUES ('old00000000', 100, ?), ('new00000000', 100, ?)", NOW - 17 * DAY, NOW - 3 * DAY);
    await compact(remote, local, { ...opts(remote), reserve: NO_RESERVE });
    expect(await col(local, "SELECT id AS k FROM videos")).toEqual(["new00000000"]);
    expect(await col(remote, "SELECT id AS k FROM videos")).toEqual(["old00000000"]);
  });
});

describe("main", () => {
  it("refuses to run (exit 1, no wrangler call, nothing deleted) when D1 does not have migration 0002", async () => {
    const dir = mkdtempSync(join(tmpdir(), "compact-main-"));
    const db = join(dir, "memory.sqlite");
    sqliteDb(db, { plans: false });
    const calls: string[][] = [];
    const code = await main(["--db", db], {
      remoteMigrations: async () => ["0001_init.sql"],
      sh: (cmd, args) => void calls.push([cmd, ...args]),
    });
    expect(code).toBe(1);
    expect(calls).toEqual([]);
  });

  it("reads migration names from wrangler d1 execute --json", () => {
    const out = JSON.stringify([{ results: [{ name: "0001_init.sql" }, { name: "0002_compact_rows.sql" }], success: true, meta: {} }], null, 2);
    expect(migrationNames(out)).toEqual(["0001_init.sql", "0002_compact_rows.sql"]);
  });
});

describe("deleteSql", () => {
  it("quotes keys as literals, 90 keys a statement, each under 100 000 bytes, and runs on SQLite", async () => {
    const db = sqliteDb();
    const long = "x".repeat(200);
    await db.run("INSERT INTO artists (key, name, status, checked_at) VALUES ('rock''n''roll', 'R', 'ok', 1), (?, 'L', 'ok', 1), ('keep', 'K', 'ok', 1)", long);
    await db.run("INSERT INTO tracks (artist_key, title_key, title, status, checked_at) VALUES ('rock''n''roll', 'it''s', 'T', 'ok', 1)");
    const many = Array.from({ length: 300 }, (_, i) => `${long}${i}'`);
    await db.run("INSERT INTO channels VALUES ('UC''rock', 'rock''n''roll'), ('UCkeep', 'keep')");
    const stmts = deleteSql({ artists: ["rock'n'roll", long, ...many], tracks: [["rock'n'roll", "it's"]], videos: [], channels: ["UC'rock", "UCkeep"] }, 10);
    // channels by their primary key, not by the unindexed artist_key
    expect(stmts.some((x) => /DELETE FROM channels WHERE channel_id IN/.test(x))).toBe(true);
    expect(stmts.some((x) => /DELETE FROM channels WHERE artist_key/.test(x))).toBe(false);
    for (const s of stmts) expect(new TextEncoder().encode(s).length).toBeLessThanOrEqual(100_000);
    expect(stmts.filter((s) => s.startsWith("DELETE FROM artists ")).length).toBe(Math.ceil(302 / 90));
    db.exec(stmts.join(";\n"));
    expect(await col(db, "SELECT key AS k FROM artists")).toEqual(["keep"]);
    expect(await count(db, "tracks")).toBe(0);
    expect(await col(db, "SELECT channel_id AS k FROM channels")).toEqual(["UCkeep"]);
  });
});

describe("backupMemory", () => {
  it("keeps the four newest daily copies", async () => {
    const dir = mkdtempSync(join(tmpdir(), "memory-backup-"));
    const db = sqliteDb(join(dir, "memory.sqlite"));
    for (let d = 0; d < 5; d++) await backupMemory(db, dir, NOW + d * DAY);
    const copies = readdirSync(dir).filter((f) => /^memory-\d{4}-\d{2}-\d{2}\.sqlite$/.test(f)).sort();
    expect(copies).toEqual(["memory-2026-12-08.sqlite", "memory-2026-12-09.sqlite", "memory-2026-12-10.sqlite", "memory-2026-12-11.sqlite"]);
    expect(existsSync(join(dir, "memory.sqlite"))).toBe(true);
  });
});
