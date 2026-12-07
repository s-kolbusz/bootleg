/**
 * Builds the memory snapshot (static files of the site) from the local
 * memory.sqlite: dist/memory/current.json and 48 parts. Run by `pnpm deploy`
 * before `wrangler deploy`; refuses a missing, tiny or shrunken memory, so a
 * deploy from the wrong machine cannot wipe the public memory.
 *
 *   pnpm memory:build [--db …] [--out dist/memory] [--force]
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { viewsFor, type ArtistRow } from "../worker/api/artists";
import type { Db } from "../worker/db/db";
import { TAXONOMY_VERSION } from "../worker/taxonomy/data";
import { sqliteDb } from "../worker/test/sqlite";
import { KINDS, PARTS, partOf, partPath, weekFloor, type Kind, type Manifest, type SnapArtist, type SnapTrack, type SnapVideo } from "../src/lib/enrich/snapshotFormat";
import { memoryPath, withLock } from "./memoryPath";

const DAY = 86_400_000;
/** Video lengths at most 30 days old (E12): 16 days + up to 7 of week rounding + up to 7 until the next compaction. */
export const SNAPSHOT_VIDEO_DAYS = 16;
export const MIN_ARTISTS = 1000;
const LIVE_URL = "https://bootleg.kolbusz.xyz/memory/current.json";

type ExecDb = Db & { exec(sql: string): void };

const META = "CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value)";
/** The local memory's generation (meta table, local only, not in D1): 0 when never compacted. */
export async function generationOf(db: Db): Promise<number> {
  await db.run(META);
  return Number((await db.all<{ value: number }>("SELECT value FROM meta WHERE key = 'generation'"))[0]?.value ?? 0);
}
/** Called by memory:compact before its deploy. */
export async function bumpGeneration(db: Db): Promise<number> {
  const next = (await generationOf(db)) + 1;
  await db.run("INSERT OR REPLACE INTO meta (key, value) VALUES ('generation', ?)", next);
  return next;
}

export interface BuildReport { manifest: Manifest; bytes: Record<Kind, { raw: number; gzip: number; largest: number }> }

async function build(db: ExecDb, outDir: string, now: number): Promise<BuildReport> {
  const parts: Record<Kind, Record<string, unknown>[]> = { a: [], t: [], v: [] };
  for (const k of KINDS) for (let i = 0; i < PARTS; i++) parts[k].push({});

  const artists = await db.all<ArtistRow>("SELECT key, name, image, fans, status, checked_at FROM artists ORDER BY key");
  // views from the raw facts of today: cached views may predate new tags, so they are hidden and the change rolled back
  db.exec("BEGIN");
  let views;
  try {
    db.exec("DELETE FROM artist_view");
    views = await viewsFor(db, artists, TAXONOMY_VERSION, false);
  } finally {
    db.exec("ROLLBACK");
  }
  for (const r of artists) {
    const a: SnapArtist = { name: r.name, image: r.image, fans: r.fans, ...views.get(r.key)!, status: r.status, checkedAt: weekFloor(r.checked_at) };
    parts.a[await partOf(r.key)][r.key] = a;
  }

  const tracks = await db.all<{ k: string; album: string | null; cover: string | null; duration_sec: number | null; release_year: number | null; guests: string; status: SnapTrack["status"]; checked_at: number }>(
    "SELECT artist_key || '|' || title_key AS k, album, cover, duration_sec, release_year, guests, status, checked_at FROM tracks ORDER BY artist_key, title_key"
  );
  for (const r of tracks) {
    const t: SnapTrack = { album: r.album, cover: r.cover, durationSec: r.duration_sec, year: r.release_year, guests: JSON.parse(r.guests), status: r.status, checkedAt: weekFloor(r.checked_at) };
    parts.t[await partOf(r.k)][r.k] = t;
  }

  const videos = await db.all<{ id: string; duration_sec: number; fetched_at: number }>(
    "SELECT id, duration_sec, fetched_at FROM videos WHERE fetched_at >= ? ORDER BY id",
    now - SNAPSHOT_VIDEO_DAYS * DAY
  );
  for (const r of videos) parts.v[await partOf(r.id)][r.id] = [r.duration_sec, weekFloor(r.fetched_at)] satisfies SnapVideo;

  const files: [string, string][] = [];
  for (const k of KINDS) for (let i = 0; i < PARTS; i++) files.push([partPath(k, i), JSON.stringify(parts[k][i])]);
  const h = createHash("sha256").update(TAXONOMY_VERSION);
  for (const [path, body] of files) h.update(`\n${path}\n${body}`);
  const manifest: Manifest = {
    id: h.digest("hex").slice(0, 12),
    taxonomyVersion: TAXONOMY_VERSION,
    builtAt: now,
    generation: await generationOf(db),
    counts: { artists: artists.length, tracks: tracks.length, videos: videos.length },
  };

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(join(outDir, "parts"), { recursive: true });
  const bytes = { a: { raw: 0, gzip: 0, largest: 0 }, t: { raw: 0, gzip: 0, largest: 0 }, v: { raw: 0, gzip: 0, largest: 0 } };
  for (const [path, body] of files) {
    writeFileSync(join(outDir, path.replace(/^memory\//, "")), body);
    const b = bytes[path.slice("memory/parts/".length, "memory/parts/".length + 1) as Kind];
    const raw = Buffer.byteLength(body);
    b.raw += raw;
    b.gzip += gzipSync(body).length;
    b.largest = Math.max(b.largest, raw);
  }
  writeFileSync(join(outDir, "current.json"), JSON.stringify(manifest));
  return { manifest, bytes };
}

export async function buildSnapshot(db: ExecDb, outDir: string, now: number): Promise<Manifest> {
  return (await build(db, outDir, now)).manifest;
}

async function liveManifest(): Promise<Manifest | null> {
  const res = await fetch(LIVE_URL, { cache: "no-store" });
  if (!res.ok || !(res.headers.get("content-type") ?? "").includes("json")) return null;
  const m = (await res.json()) as Manifest;
  return m && typeof m === "object" && m.counts ? m : null;
}

export interface MainDeps { live?: () => Promise<Manifest | null>; log?: (s: string) => void; now?: number }

/** Returns the process exit code. */
export async function main(argv: string[], deps: MainDeps = {}): Promise<number> {
  const log = deps.log ?? ((s: string) => console.log(s));
  const flag = (n: string) => {
    const i = argv.indexOf(n);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const dbPath = memoryPath(argv);
  const out = flag("--out") ?? "dist/memory";
  const force = argv.includes("--force");
  // sqliteDb would create a missing file and the deploy would publish an empty memory
  if (!existsSync(dbPath)) {
    log(`brak pamięci ${dbPath}: podaj --db albo BOOTLEG_MEMORY`);
    return 1;
  }
  try {
    return await withLock(dbPath, async () => {
      const db = sqliteDb(dbPath, { plans: false });
      const [{ a, t }] = await db.all<{ a: number; t: number }>("SELECT (SELECT COUNT(*) FROM artists) AS a, (SELECT COUNT(*) FROM tracks) AS t");
      if (a < MIN_ARTISTS) {
        log(`za mało wykonawców w ${dbPath}: ${a} (najmniej ${MIN_ARTISTS})`);
        return 1;
      }
      const live = await (deps.live ?? liveManifest)();
      const generation = await generationOf(db);
      // a machine with an older copy of the memory would publish a snapshot missing what later compactions moved
      if (live && typeof live.generation === "number" && generation < live.generation) {
        if (!force) {
          log(`pamięć starsza niż na stronie: pokolenie ${generation}, na stronie ${live.generation}; --force, jeśli to zamierzone`);
          return 1;
        }
        log(`--force: pokolenie ${generation}, na stronie ${live.generation}`);
      }
      if (live && (a < live.counts.artists * 0.9 || t < live.counts.tracks * 0.9)) {
        const what = `wykonawcy ${a} (na stronie ${live.counts.artists}), utwory ${t} (na stronie ${live.counts.tracks})`;
        if (!force) {
          log(`pamięć o ponad 10% mniejsza niż na stronie: ${what}; --force, jeśli to zamierzone`);
          return 1;
        }
        log(`--force: ${what}`);
      }
      const r = await build(db, out, deps.now ?? Date.now());
      log(`zdjęcie ${r.manifest.id}: ${JSON.stringify(r.manifest.counts)}`);
      const kb = (n: number) => `${(n / 1024).toFixed(0)} KB`;
      let raw = 0;
      let gz = 0;
      for (const k of KINDS) {
        const b = r.bytes[k];
        raw += b.raw;
        gz += b.gzip;
        log(`  ${k}: surowo ${kb(b.raw)}, gzip ${kb(b.gzip)}, największa część ${kb(b.largest)}`);
      }
      log(`  razem: surowo ${kb(raw)}, gzip ${kb(gz)}`);
      return 0;
    });
  } catch (e) {
    log(e instanceof Error ? e.message : String(e));
    return 1;
  }
}

if (process.argv[1] && /memory-build\.ts$/.test(process.argv[1])) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}
