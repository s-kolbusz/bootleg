/**
 * POST /api/enrich/videos (spec W4.4): real video lengths from YouTube, kept
 * at most 30 days (E12). Older and unknown ids are queued; a video YouTube
 * did not return is stored as 0 and answered as neither known nor pending.
 */
import { inChunks } from "../db/db";
import { videoBatches } from "../queue/process";
import { handler, list, need, ok, placeholders, queueMissing, STALE, VIDEO_ID } from "./common";
import { limitFor, writeLimitFor } from "./limits";
import type { VideosResponse } from "./types";

export const videos = handler(async (db, body, opts) => {
  const raw = list(body, "ids", opts, 500);
  need(raw.every((id) => typeof id === "string" && VIDEO_ID.test(id)), "ids: 11-character YouTube ids");
  const ids = [...new Set(raw as string[])];
  const limit = await limitFor(db, opts.now);
  const writeLimit = await writeLimitFor(db, opts.now);
  if (limit?.kind === "cloudflare") return ok({ durations: {}, pending: ids, limit } satisfies VideosResponse);

  const durations: VideosResponse["durations"] = {};
  const seen = new Set<string>();
  for (const chunk of inChunks(ids, 99)) {
    const rows = await db.all<{ id: string; duration_sec: number }>(
      `SELECT id, duration_sec FROM videos WHERE fetched_at >= ? AND id IN (${placeholders(chunk.length)})`,
      opts.now - STALE,
      ...chunk
    );
    for (const r of rows) {
      seen.add(r.id);
      if (r.duration_sec > 0) durations[r.id] = { sec: r.duration_sec, source: "youtube" };
    }
  }
  const pending = ids.filter((id) => !seen.has(id));
  // 50 ids to a queue row (schema 0002): one written row instead of 50
  const q = await queueMissing(db, writeLimit ? pending.map((id) => ({ kind: "videos" as const, key: id, input: [id] })) : await videoBatches(db, pending), opts, writeLimit);
  const res: VideosResponse = { durations, pending, limit: limit ?? q.limit ?? null };
  if (pending.length > 0) res.retryAfterSec = q.retryAfterSec;
  return ok(res, q.enqueued, pending.length > 0);
});
