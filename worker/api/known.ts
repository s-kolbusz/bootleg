/**
 * GET /api/enrich/known (spec W4.1): which artists, videos and artist
 * channels the shared memory knows or has queued, plus track keys
 * (artistKey|titleKey) so the client can draw decoy tracks too. Keys and ids only, never
 * genres, cities or photos (E3). Cached at the edge for an hour. Above ~1 MB
 * the list is split into 16 parts by the first hex digit of SHA-1 of the key
 * (letters in keys are unevenly spread, so the spec's "first character" is not used).
 */
import type { Db } from "../db/db";
import type { Env } from "../env";
import { TAXONOMY_VERSION } from "../taxonomy/data";
import { ok, STALE, type Opts, type Result } from "./common";
import { recordReads } from "./limits";
import { d1Db } from "../db/db";
import type { KnownResponse } from "./types";

const MAX_BYTES = 1_000_000;
const PARTS = 16;

async function partOf(key: string): Promise<number> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(key)));
  return h[0] >> 4;
}

export async function known(db: Db, part: number | null, opts: Opts): Promise<Result> {
  const col = async (sql: string, ...p: unknown[]) => (await db.all<{ k: string }>(sql, ...p)).map((r) => r.k);
  const artists = await col("SELECT key AS k FROM artists UNION SELECT key AS k FROM queue WHERE kind = 'artist' ORDER BY k");
  const videos = await col(
    "SELECT id AS k FROM videos WHERE fetched_at >= ? UNION SELECT key AS k FROM queue WHERE kind = 'video' ORDER BY k",
    opts.now - STALE
  );
  const channels = await col("SELECT channel_id AS k FROM channels ORDER BY k");
  const tracks = await col("SELECT artist_key || '|' || title_key AS k FROM tracks UNION SELECT key AS k FROM queue WHERE kind = 'track' ORDER BY k");
  const all: KnownResponse = { taxonomyVersion: opts.version!, parts: 1, artists, videos, channels, tracks };
  if (JSON.stringify(all).length <= (opts.maxBytes ?? MAX_BYTES)) return ok(all);
  if (part === null) return ok({ taxonomyVersion: opts.version!, parts: PARTS, artists: [], videos: [], channels: [], tracks: [] } satisfies KnownResponse);
  const pick = async (keys: string[]) => {
    const out: string[] = [];
    for (const k of keys) if ((await partOf(k)) === part) out.push(k);
    return out;
  };
  return ok({ taxonomyVersion: opts.version!, parts: PARTS, artists: await pick(artists), videos: await pick(videos), channels: await pick(channels), tracks: await pick(tracks) } satisfies KnownResponse);
}

export async function knownRoute(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(req.url);
  const p = url.searchParams.get("part");
  const part = p === null ? null : Number(p);
  if (part !== null && !(Number.isInteger(part) && part >= 0 && part < PARTS)) return new Response("Bad part", { status: 400 });
  const cache = (globalThis as { caches?: { default: Cache } }).caches?.default;
  const cacheKey = new Request(`${url.origin}/api/enrich/known?v=${TAXONOMY_VERSION}${p === null ? "" : `&part=${part}`}`);
  const hit = await cache?.match(cacheKey);
  if (hit) return hit;
  const db = d1Db(env.DB);
  const now = Date.now();
  const r = await known(db, part, { now, admin: false, version: TAXONOMY_VERSION });
  const res = new Response(JSON.stringify(r.body), {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=3600" },
  });
  if (cache) ctx.waitUntil(cache.put(cacheKey, res.clone()));
  ctx.waitUntil(recordReads(db, now, db.rowsRead()));
  return res;
}
