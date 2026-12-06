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

export async function recordReads(db: Db, now: number, rows: number): Promise<void> {
  if (rows > 0) await bumpUsage(db, utcDay(now), "d1_rows_read", rows);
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
