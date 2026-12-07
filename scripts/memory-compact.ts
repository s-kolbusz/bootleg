/**
 * Weekly compaction (plan 2026-12-07, task 7): moves what D1 learned since the
 * last snapshot into the local memory.sqlite, deploys the site with a new
 * snapshot, then deletes the moved rows from D1 within the day's write budget,
 * keeping a random reserve of decoys there. Order matters: nothing leaves D1
 * before the deploy that publishes it has succeeded.
 *
 *   pnpm memory:compact [--db …]
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Db } from "../worker/db/db";
import { utcDay } from "../worker/queue/process";
import { sqliteDb } from "../worker/test/sqlite";
import { bumpGeneration, SNAPSHOT_VIDEO_DAYS } from "./memory-build";
import { memoryPath, withLock } from "./memoryPath";

const MIN = 60_000;
const DAY = 86_400_000;
/** The local clock and the Worker's may differ: rows from the last 10 minutes wait for the next run. */
const CUTOFF_MS = 10 * MIN;
/** Rows written a day that the deletes may bring D1 to (of 100 000 on the free plan). */
const WRITE_BUDGET = 80_000;
/** A deleted row costs itself plus one write for its primary-key index. */
const ROW_COST = 2;
const KEYS_PER_STATEMENT = 90;
const MAX_STATEMENT_BYTES = 90_000;
/** Videos older than this are not kept anywhere (YouTube terms, E12). */
const VIDEO_MAX_AGE = 30 * DAY;
export const RESERVE = { artists: 2000, tracks: 2000, videos: 10_000 };
const D1_NAME = "bootleg-enrich";
const TABLES = ["artists", "artist_tags", "artist_similar", "artist_view", "tracks", "videos", "channels", "queue", "usage"];

type ExecDb = Db & { exec(sql: string): void };
export interface Counts { artists: number; tracks: number; videos: number; channels: number }
export interface MovedKeys { artists: string[]; tracks: [artistKey: string, titleKey: string][]; videos: string[]; channels: string[] }
export interface CompactOpts {
  deploy: () => Promise<void>;
  deleteRemote: (sql: string) => Promise<void>;
  backup: () => Promise<void>;
  writtenToday: number;
  now: number;
  /** Decoys left in D1 for /known; default RESERVE. */
  reserve?: { artists: number; tracks: number; videos: number };
}

interface ArtistRow { key: string; name: string; deezer_id: number | null; mb_id: string | null; image: string | null; fans: number | null; country: string | null; status: string; checked_at: number }
interface TagRow { artist_key: string; source: string; tag: string; weight: number }
interface SimilarRow { artist_key: string; rank: number; similar_key: string; similar_name: string }
interface TrackRow { artist_key: string; title_key: string; title: string; album: string | null; cover: string | null; duration_sec: number | null; release_year: number | null; guests: string; status: string; checked_at: number }
interface VideoRow { id: string; duration_sec: number; fetched_at: number }
interface ChannelRow { channel_id: string; artist_key: string }

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;
const bytes = (s: string) => new TextEncoder().encode(s).length;

/** Groups of at most 90 items whose rendered list stays under 90 000 bytes. */
function groups<T>(items: T[], render: (t: T) => string): string[] {
  const out: string[] = [];
  let cur: string[] = [];
  let size = 0;
  for (const t of items) {
    const r = render(t);
    if (cur.length > 0 && (cur.length >= KEYS_PER_STATEMENT || size + bytes(r) + 2 > MAX_STATEMENT_BYTES)) {
      out.push(cur.join(", "));
      cur = [];
      size = 0;
    }
    cur.push(r);
    size += bytes(r) + 2;
  }
  if (cur.length > 0) out.push(cur.join(", "));
  return out;
}

/**
 * DELETE statements with the keys as literals (D1 allows 100 bound parameters, a
 * statement up to 100 000 bytes). A row checked again after the cutoff stays; an
 * artist's tags, similar artists, cached views and channels go only once its row is gone.
 */
export function deleteSql(keys: MovedKeys, cutoff: number): string[] {
  const out: string[] = [];
  for (const list of groups(keys.artists, lit)) {
    out.push(`DELETE FROM artists WHERE key IN (${list}) AND checked_at <= ${cutoff}`);
    for (const t of ["artist_tags", "artist_similar", "artist_view"]) {
      out.push(`DELETE FROM ${t} WHERE artist_key IN (${list}) AND artist_key NOT IN (SELECT key FROM artists)`);
    }
  }
  // channels by channel_id (their primary key; artist_key has no index), still only once their artist is gone
  for (const list of groups(keys.channels, lit)) {
    out.push(`DELETE FROM channels WHERE channel_id IN (${list}) AND artist_key NOT IN (SELECT key FROM artists)`);
  }
  for (const list of groups(keys.tracks, ([a, t]) => `(${lit(a)}, ${lit(t)})`)) {
    out.push(`DELETE FROM tracks WHERE (artist_key, title_key) IN (VALUES ${list}) AND checked_at <= ${cutoff}`);
  }
  for (const list of groups(keys.videos, lit)) out.push(`DELETE FROM videos WHERE id IN (${list}) AND fetched_at <= ${cutoff}`);
  return out;
}

/** The n keys with the smallest SHA-1: stable while those rows stay. */
function reserveOf(keys: string[], n: number): Set<string> {
  const sha = (k: string) => createHash("sha1").update(k).digest("hex");
  return new Set(keys.map((k) => [sha(k), k] as const).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).slice(0, n).map(([, k]) => k));
}

const countBy = <T>(rows: T[], key: (r: T) => string) => {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + 1);
  return m;
};

export async function compact(remote: Db, local: Db, o: CompactOpts): Promise<{ moved: Counts; deleted: Counts; reserve: Counts }> {
  const cutoff = o.now - CUTOFF_MS;
  // the export read every row of our tables; D1 bills them like the Worker's reads
  let exportedRows = 0;
  for (const t of TABLES) exportedRows += (await remote.all<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`))[0].n;

  // ---- what D1 has that the local memory lacks
  const artists = await remote.all<ArtistRow>(
    "SELECT * FROM artists WHERE checked_at <= ? AND key NOT IN (SELECT key FROM queue WHERE kind = 'mb') ORDER BY key",
    cutoff
  );
  const moving = new Set(artists.map((a) => a.key));
  const tags = (await remote.all<TagRow>("SELECT * FROM artist_tags")).filter((t) => moving.has(t.artist_key));
  const similar = (await remote.all<SimilarRow>("SELECT * FROM artist_similar")).filter((s) => moving.has(s.artist_key));
  const views = countBy(await remote.all<{ artist_key: string }>("SELECT artist_key FROM artist_view"), (v) => v.artist_key);
  const tracks = await remote.all<TrackRow>("SELECT * FROM tracks WHERE checked_at <= ? ORDER BY artist_key, title_key", cutoff);
  const videos = await remote.all<VideoRow>(
    "SELECT * FROM videos WHERE fetched_at >= ? AND fetched_at <= ? ORDER BY id",
    o.now - SNAPSHOT_VIDEO_DAYS * DAY,
    cutoff
  );
  const channels = await remote.all<ChannelRow>("SELECT * FROM channels ORDER BY channel_id");

  // ---- the local memory: old video lengths go before the backup copies them
  await local.run("DELETE FROM videos WHERE fetched_at < ?", o.now - VIDEO_MAX_AGE);
  await o.backup();

  // ---- upsert; a local row checked later than D1's wins
  const localArtists = new Map((await local.all<{ key: string; checked_at: number }>("SELECT key, checked_at FROM artists")).map((r) => [r.key, r.checked_at]));
  const localTracks = new Map((await local.all<{ k: string; checked_at: number }>("SELECT artist_key || char(0) || title_key AS k, checked_at FROM tracks")).map((r) => [r.k, r.checked_at]));
  const localVideos = new Map((await local.all<{ id: string; fetched_at: number }>("SELECT id, fetched_at FROM videos")).map((r) => [r.id, r.fetched_at]));
  const tagsOf = Map.groupBy(tags, (t) => t.artist_key);
  const similarOf = Map.groupBy(similar, (s) => s.artist_key);
  const stmts: [string, unknown[]][] = [];
  for (const a of artists) {
    if ((localArtists.get(a.key) ?? -Infinity) > a.checked_at) continue;
    stmts.push(
      ["INSERT OR REPLACE INTO artists (key, name, deezer_id, mb_id, image, fans, country, status, checked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", [a.key, a.name, a.deezer_id, a.mb_id, a.image, a.fans, a.country, a.status, a.checked_at]],
      ["DELETE FROM artist_tags WHERE artist_key = ?", [a.key]],
      ["DELETE FROM artist_similar WHERE artist_key = ?", [a.key]],
      // views are recomputed from the new facts by memory:build
      ["DELETE FROM artist_view WHERE artist_key = ?", [a.key]]
    );
    for (const t of tagsOf.get(a.key) ?? []) stmts.push(["INSERT INTO artist_tags (artist_key, source, tag, weight) VALUES (?, ?, ?, ?)", [t.artist_key, t.source, t.tag, t.weight]]);
    for (const s of similarOf.get(a.key) ?? []) stmts.push(["INSERT INTO artist_similar (artist_key, rank, similar_key, similar_name) VALUES (?, ?, ?, ?)", [s.artist_key, s.rank, s.similar_key, s.similar_name]]);
  }
  for (const t of tracks) {
    if ((localTracks.get(`${t.artist_key}\u0000${t.title_key}`) ?? -Infinity) > t.checked_at) continue;
    stmts.push([
      "INSERT OR REPLACE INTO tracks (artist_key, title_key, title, album, cover, duration_sec, release_year, guests, status, checked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [t.artist_key, t.title_key, t.title, t.album, t.cover, t.duration_sec, t.release_year, t.guests, t.status, t.checked_at],
    ]);
  }
  for (const v of videos) {
    if ((localVideos.get(v.id) ?? -Infinity) > v.fetched_at) continue;
    stmts.push(["INSERT OR REPLACE INTO videos (id, duration_sec, fetched_at) VALUES (?, ?, ?)", [v.id, v.duration_sec, v.fetched_at]]);
  }
  for (const c of channels) stmts.push(["INSERT OR REPLACE INTO channels (channel_id, artist_key) VALUES (?, ?)", [c.channel_id, c.artist_key]]);
  await local.batch(stmts);
  await bumpGeneration(local);

  // ---- publish; a failed deploy throws here and D1 keeps everything
  await o.deploy();

  // ---- the decoy reserve: the same keys week after week (smallest SHA-1 among this run's rows), so decoys
  // pinned in browsers stay in /known; a random draw would re-pin them and comparing batches would expose the items
  const res = o.reserve ?? RESERVE;
  const tKey = (t: TrackRow) => `${t.artist_key}|${t.title_key}`;
  const keepA = reserveOf(artists.map((a) => a.key), res.artists);
  const keepT = reserveOf(tracks.map(tKey), res.tracks);
  const keepV = reserveOf(videos.map((v) => v.id), res.videos);

  // ---- deletes within the day's budget; the rest waits for the next run
  const channelsOf = Map.groupBy(channels, (c) => c.artist_key);
  const del: MovedKeys = { artists: [], tracks: [], videos: [], channels: [] };
  // the "compacted" mark and the two usage counters written with the deletes
  const overhead = 3 * ROW_COST;
  const budget = Math.max(0, WRITE_BUDGET - o.writtenToday) - overhead;
  let left = budget;
  let full = false;
  const take = (cost: number) => {
    if (full || cost > left) return (full = true), false;
    left -= cost;
    return true;
  };
  for (const a of artists) {
    if (keepA.has(a.key)) continue;
    const ch = channelsOf.get(a.key) ?? [];
    if (!take(ROW_COST * (1 + (tagsOf.get(a.key)?.length ?? 0) + (similarOf.get(a.key)?.length ?? 0) + (views.get(a.key) ?? 0) + ch.length))) break;
    del.artists.push(a.key);
    del.channels.push(...ch.map((c) => c.channel_id));
  }
  for (const t of tracks) {
    if (keepT.has(tKey(t))) continue;
    if (!take(ROW_COST)) break;
    del.tracks.push([t.artist_key, t.title_key]);
  }
  for (const v of videos) {
    if (keepV.has(v.id)) continue;
    if (!take(ROW_COST)) break;
    del.videos.push(v.id);
  }
  // the Worker stops at its own write limit from usage: it must see what this run spends
  const bump = (metric: string, n: number) =>
    `INSERT INTO usage (day, metric, value) VALUES (${lit(utcDay(o.now))}, '${metric}', ${n}) ON CONFLICT(day, metric) DO UPDATE SET value = value + excluded.value`;
  const sql = [
    ...deleteSql(del, cutoff),
    bump("compacted", 1),
    bump("d1_rows_written", budget - left + overhead),
    bump("d1_rows_read", exportedRows),
  ];
  await o.deleteRemote(sql.join(";\n") + ";\n");

  return {
    moved: { artists: artists.length, tracks: tracks.length, videos: videos.length, channels: channels.length },
    deleted: { artists: del.artists.length, tracks: del.tracks.length, videos: del.videos.length, channels: del.channels.length },
    reserve: { artists: keepA.size, tracks: keepT.size, videos: keepV.size, channels: 0 },
  };
}

/** VACUUM INTO memory-YYYY-MM-DD.sqlite next to the memory; the four newest copies stay. */
export async function backupMemory(db: ExecDb, dir: string, now: number, keep = 4): Promise<string> {
  const file = join(dir, `memory-${utcDay(now)}.sqlite`);
  rmSync(file, { force: true });
  db.exec(`VACUUM INTO ${lit(file)}`);
  const copies = readdirSync(dir).filter((f) => /^memory-\d{4}-\d{2}-\d{2}\.sqlite$/.test(f)).sort();
  for (const old of copies.slice(0, Math.max(0, copies.length - keep))) rmSync(join(dir, old));
  return file;
}

function sh(cmd: string, args: string[], env: NodeJS.ProcessEnv = process.env): void {
  const r = spawnSync(cmd, args, { stdio: "inherit", env });
  if (r.status !== 0) throw new Error(`${cmd} ${args.slice(0, 4).join(" ")} … zakończone kodem ${r.status}`);
}

async function main(argv: string[]): Promise<number> {
  const dbPath = memoryPath(argv);
  if (!existsSync(dbPath)) {
    console.error(`brak pamięci ${dbPath}: podaj --db albo BOOTLEG_MEMORY`);
    return 1;
  }
  return withLock(dbPath, async () => {
    const now = Date.now();
    const tmp = mkdtempSync(join(tmpdir(), "bootleg-compact-"));
    try {
      const exported = join(tmp, "d1.sql");
      // only our tables: the export would otherwise carry D1's own (d1_migrations, _cf_*)
      sh("pnpm", ["exec", "wrangler", "d1", "export", D1_NAME, "--remote", "--no-schema", "--output", exported, ...TABLES.flatMap((t) => ["--table", t])]);
      const remote = sqliteDb(":memory:", { plans: false });
      remote.exec(readFileSync(exported, "utf8"));
      const [w] = await remote.all<{ value: number }>("SELECT value FROM usage WHERE day = ? AND metric = 'd1_rows_written'", utcDay(now));
      const local = sqliteDb(dbPath, { plans: false });
      const r = await compact(remote, local, {
        // memory:build in the deploy reads the same file, under this process's lock
        deploy: async () => sh("pnpm", ["run", "deploy"], { ...process.env, BOOTLEG_MEMORY: dbPath, BOOTLEG_LOCK_HOLDER: String(process.pid) }),
        deleteRemote: async (sql) => {
          const file = join(tmp, "delete.sql");
          writeFileSync(file, sql);
          sh("pnpm", ["exec", "wrangler", "d1", "execute", D1_NAME, "--remote", "--file", file, "--yes"]);
        },
        backup: async () => void (await backupMemory(local, dirname(dbPath), now)),
        writtenToday: w?.value ?? 0,
        now,
      });
      console.log(JSON.stringify(r));
      return 0;
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
}

if (process.argv[1] && /memory-compact\.ts$/.test(process.argv[1])) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    }
  );
}
