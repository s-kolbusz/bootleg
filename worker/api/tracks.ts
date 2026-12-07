/**
 * POST /api/enrich/tracks (spec W4.3): album, cover, length and guests from
 * Deezer, matched by (artist key, cleaned title). Unknown ones are queued.
 */
import { inChunks } from "../db/db";
import { trackTitleKey, type TrackInput } from "../queue/process";
import { handler, isText, list, need, ok, queueMissing, STALE } from "./common";
import { limitFor, writeLimitFor } from "./limits";
import type { TrackInfo, TrackItem, TracksResponse } from "./types";

function parse(raw: unknown): TrackItem {
  const o = (raw ?? {}) as Record<string, unknown>;
  need(isText(o.artistKey) && isText(o.artistName) && isText(o.title), "artistKey, artistName, title: text up to 200 characters");
  return { artistKey: o.artistKey as string, artistName: o.artistName as string, title: o.title as string };
}

interface TrackRow { artist_key: string; title_key: string; album: string | null; cover: string | null; duration_sec: number | null; release_year: number | null; guests: string; status: TrackInfo["status"]; checked_at: number }

export const tracks = handler(async (db, body, opts) => {
  const items = list(body, "items", opts).map(parse);
  const limit = await limitFor(db, opts.now);
  const writeLimit = await writeLimitFor(db, opts.now);
  const queueKey = (i: TrackItem) => `${i.artistKey}|${trackTitleKey(i.title)}`;
  if (limit?.kind === "cloudflare") return ok({ done: [], pending: items.map(queueKey), limit } satisfies TracksResponse);

  const done: TrackInfo[] = [];
  const missing: TrackItem[] = [];
  // one query per 49 pairs (98 parameters), not per track: a request may make at most 1 000 D1 calls
  const rows = new Map<string, TrackRow>();
  const pairs = [...new Map(items.map((i) => [queueKey(i), [i.artistKey, trackTitleKey(i.title)]])).values()];
  for (const chunk of inChunks(pairs, 49)) {
    const got = await db.all<TrackRow>(
      `SELECT artist_key, title_key, album, cover, duration_sec, release_year, guests, status, checked_at FROM tracks WHERE (artist_key, title_key) IN (VALUES ${chunk.map(() => "(?, ?)").join(",")})`,
      ...chunk.flat()
    );
    for (const g of got) rows.set(`${g.artist_key}|${g.title_key}`, g);
  }
  for (const i of items) {
    const r = rows.get(queueKey(i));
    if (!r || (r.status === "not-found" && r.checked_at < opts.now - STALE)) {
      missing.push(i);
      continue;
    }
    done.push({ artistKey: i.artistKey, title: i.title, album: r.album, cover: r.cover, durationSec: r.duration_sec, year: r.release_year, guests: JSON.parse(r.guests), status: r.status });
  }
  const q = await queueMissing(
    db,
    missing.map((i) => ({ kind: "track" as const, key: queueKey(i), input: { artistKey: i.artistKey, artistName: i.artistName, title: i.title } satisfies TrackInput })), opts, writeLimit);
  const res: TracksResponse = { done, pending: [...new Set(missing.map(queueKey))], limit: limit ?? q.limit ?? null };
  if (missing.length > 0) res.retryAfterSec = q.retryAfterSec;
  return ok(res, q.enqueued, missing.length > 0);
});
