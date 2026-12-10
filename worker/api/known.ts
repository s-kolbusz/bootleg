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
import { limitFor, recordUsage } from "./limits";
import { d1Db } from "../db/db";
import type { KnownResponse } from "./types";

const MAX_BYTES = 1_000_000;
const PARTS = 16;

async function partOf(key: string): Promise<number> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(key)));
  return h[0] >> 4;
}

/**
 * The whole answer from one read of the tables: "" is the index (the full list
 * when it fits in ~1 MB, else an empty one saying parts = 16), "0".."15" the parts.
 */
export async function knownAll(db: Db, opts: Opts): Promise<Record<string, KnownResponse>> {
  const col = async (sql: string, ...p: unknown[]) => (await db.all<{ k: string }>(sql, ...p)).map((r) => r.k);
  const artists = await col("SELECT key AS k FROM artists UNION SELECT key AS k FROM queue WHERE kind = 'artist' ORDER BY k");
  const videos = await col(
    "SELECT id AS k FROM videos WHERE fetched_at >= ? UNION SELECT j.value AS k FROM queue q, json_each(q.input) j WHERE q.kind = 'videos' ORDER BY k",
    opts.now - STALE
  );
  const channels = await col("SELECT channel_id AS k FROM channels ORDER BY k");
  const tracks = await col("SELECT artist_key || '|' || title_key AS k FROM tracks UNION SELECT key AS k FROM queue WHERE kind = 'track' ORDER BY k");
  const v = opts.version!;
  const all: KnownResponse = { taxonomyVersion: v, parts: 1, artists, videos, channels, tracks };
  if (JSON.stringify(all).length <= (opts.maxBytes ?? MAX_BYTES)) return { "": all };
  const out: Record<string, KnownResponse> = { "": { taxonomyVersion: v, parts: PARTS, artists: [], videos: [], channels: [], tracks: [] } };
  for (let p = 0; p < PARTS; p++) out[String(p)] = { taxonomyVersion: v, parts: PARTS, artists: [], videos: [], channels: [], tracks: [] };
  for (const field of ["artists", "videos", "channels", "tracks"] as const) {
    for (const k of all[field]) out[String(await partOf(k))][field].push(k);
  }
  return out;
}

export async function known(db: Db, part: number | null, opts: Opts): Promise<Result> {
  const all = await knownAll(db, opts);
  return ok(all[part === null ? "" : String(part)] ?? all[""]);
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
  // over the read budget: no full read of the tables until the reset
  const limit = await limitFor(db, now);
  if (limit) return new Response("Read budget used up", { status: 503, headers: { "Retry-After": String(Math.max(60, Math.ceil((Date.parse(limit.resetsAt) - now) / 1000))) } });
  // one read fills the index and every part, so 16 part requests cost one read, not 17
  const all = await knownAll(db, { now, admin: false, version: TAXONOMY_VERSION });
  const respond = (body: KnownResponse) =>
    new Response(JSON.stringify(body), { headers: { "content-type": "application/json", "cache-control": "public, max-age=3600" } });
  if (cache) {
    for (const [k, body] of Object.entries(all)) {
      ctx.waitUntil(cache.put(new Request(`${url.origin}/api/enrich/known?v=${TAXONOMY_VERSION}${k === "" ? "" : `&part=${k}`}`), respond(body)));
    }
  }
  ctx.waitUntil(recordUsage(db, now));
  return respond(all[p === null ? "" : String(part)] ?? all[""]);
}
