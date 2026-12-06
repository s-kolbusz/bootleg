/**
 * Daily limits (spec W9). Cloudflare: rows read from D1 per UTC day, counted
 * by the API after every request; the block starts at 4.5 M of the free 5 M so
 * the queue and the cleanup still have room. YouTube: the queue marks the
 * Pacific day on quotaExceeded.
 */
import type { Db } from "../db/db";
import { bumpUsage, nextPacificMidnight, nextUtcMidnight, pacificDay, utcDay } from "../queue/process";
import type { Limit } from "./types";

export const D1_READ_LIMIT = 4_500_000;
/** Of the free 100 000 rows written a day: requests stop writing here, the queue 5 000 earlier. */
export const D1_WRITE_LIMIT = 95_000;

export async function recordReads(db: Db, now: number, rows: number): Promise<void> {
  if (rows > 0) await bumpUsage(db, utcDay(now), "d1_rows_read", rows);
}

/** Reads and writes this Db object made, added to today's (UTC) counters. */
export async function recordUsage(db: Db, now: number): Promise<void> {
  const reads = db.rowsRead();
  const writes = db.rowsWritten();
  if (reads > 0) await bumpUsage(db, utcDay(now), "d1_rows_read", reads);
  // +1: this counter's own row
  if (writes > 0) await bumpUsage(db, utcDay(now), "d1_rows_written", writes + 1);
}

export async function writesToday(db: Db, now: number): Promise<number> {
  return (await db.all<{ value: number }>("SELECT value FROM usage WHERE day = ? AND metric = 'd1_rows_written'", utcDay(now)))[0]?.value ?? 0;
}

/** Over the write budget: answers from memory still work, nothing new is cached or queued until 00:00 UTC. */
export async function writeLimitFor(db: Db, now: number): Promise<Limit | null> {
  return (await writesToday(db, now)) >= D1_WRITE_LIMIT ? { kind: "cloudflare", resetsAt: new Date(nextUtcMidnight(now)).toISOString() } : null;
}

export async function limitFor(db: Db, now: number): Promise<Limit | null> {
  const rows = await db.all<{ day: string; metric: string; value: number }>(
    "SELECT day, metric, value FROM usage WHERE (day = ? AND metric = 'd1_rows_read') OR (day = ? AND metric = 'youtube_limit')",
    utcDay(now),
    pacificDay(now)
  );
  const reads = rows.find((r) => r.metric === "d1_rows_read")?.value ?? 0;
  if (reads > D1_READ_LIMIT) {
    await db.run("INSERT OR IGNORE INTO usage (day, metric, value) VALUES (?, 'cloudflare_limit', 1)", utcDay(now));
    return { kind: "cloudflare", resetsAt: new Date(nextUtcMidnight(now)).toISOString() };
  }
  if (rows.some((r) => r.metric === "youtube_limit")) return { kind: "youtube", resetsAt: new Date(nextPacificMidnight(now)).toISOString() };
  return null;
}
