/**
 * Shared pieces of the /api/enrich/* handlers: request validation (plan
 * "Na co patrzeć" 6), the queue cap, the retry estimate, and the wrapper that
 * turns a handler into a Worker route (D1, rows-read counter, queue kick).
 */
import type { Limit } from "./types";
import { d1Db, type Db } from "../db/db";
import type { Env } from "../env";
import { enqueue, nextUtcMidnight, queueSize, type QueueItem } from "../queue/process";
import { TAXONOMY_VERSION } from "../taxonomy/data";
import { isAdmin } from "./guard";
import { recordUsage } from "./limits";

export const MAX_TEXT = 200;
export const MAX_TITLES = 3;
export const BATCH = 50;
export const ADMIN_BATCH = 1000;
export const QUEUE_CAP = 20_000;
/** One queued item takes ~3.3 s at the sources' pace (MusicBrainz 1.1 s, ×3 lookups). */
const SEC_PER_ITEM = 3.3;
export const STALE = 30 * 86_400_000;
export const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

export interface Opts { now: number; admin: boolean; version?: string; maxBytes?: number; /** QUEUE_PAUSED=1: nothing is queued, callers get the daily-limit answer. */ paused?: boolean }
export interface Result {
  status: number;
  body: unknown;
  enqueued: number;
  /** Something is still waiting: wake the queue even if nothing new was added (a lost alarm must not strand items). */
  wake?: boolean;
  headers?: Record<string, string>;
}

export class Invalid extends Error {
  constructor(readonly status: 400 | 413, message: string) {
    super(message);
  }
}

export const isText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= MAX_TEXT;

export function list(body: unknown, field: string, opts: Opts, max = BATCH): unknown[] {
  const arr = body && typeof body === "object" ? (body as Record<string, unknown>)[field] : undefined;
  if (!Array.isArray(arr)) throw new Invalid(400, `${field} must be a list`);
  if (arr.length > (opts.admin ? ADMIN_BATCH : max)) throw new Invalid(413, "batch too large");
  return arr;
}

export function need(ok: boolean, what: string): void {
  if (!ok) throw new Invalid(400, what);
}

export const ok = (body: unknown, enqueued = 0, wake = enqueued > 0): Result => ({ status: 200, body, enqueued, wake });

/**
 * Queue what is missing unless 20 000 items already wait (the admin token skips the cap); returns the number
 * added and the retry estimate for the caller.
 */
export async function queueMissing(
  db: Db,
  /** A function is called only when something will be queued (it may read the queue). */
  itemsOrMake: QueueItem[] | { count: number; make: () => Promise<QueueItem[]> },
  opts: { now: number; admin: boolean; paused?: boolean },
  writeLimit: Limit | null = null
): Promise<{ enqueued: number; retryAfterSec?: number; limit?: Limit }> {
  const count = Array.isArray(itemsOrMake) ? itemsOrMake.length : itemsOrMake.count;
  if (count === 0) return { enqueued: 0 };
  // a paused queue would never answer: say "daily limit", which the client shows with a resume time and keeps progress
  if (opts.paused && !opts.admin) return { enqueued: 0, limit: { kind: "cloudflare", resetsAt: new Date(nextUtcMidnight(opts.now)).toISOString() } };
  // over the day's write budget nothing is queued; the client waits for 00:00 UTC
  if (writeLimit) return { enqueued: 0, limit: writeLimit };
  const size = await queueSize(db);
  // the cap stops strangers flooding the queue; the admin seeding the memory is not held back
  const over = size >= QUEUE_CAP && !opts.admin;
  const enqueued = over ? 0 : await enqueue(db, Array.isArray(itemsOrMake) ? itemsOrMake : await itemsOrMake.make(), opts.now);
  return { enqueued, retryAfterSec: Math.max(5, Math.ceil((size + enqueued) * SEC_PER_ITEM)) };
}

export type Handler = (db: Db, body: unknown, opts: Opts) => Promise<Result>;

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

/** Wraps a handler as a POST route: parses JSON, counts D1 reads, wakes the queue. */
export function route(handler: Handler) {
  return async (req: Request, env: Env, ctx: ExecutionContext): Promise<Response> => {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return json(400, { error: "invalid JSON" });
    }
    const db = d1Db(env.DB);
    const now = Date.now();
    let r: Result;
    try {
      r = await handler(db, body, { now, admin: isAdmin(req, env), version: TAXONOMY_VERSION, paused: env.QUEUE_PAUSED === "1" });
    } catch (e) {
      if (e instanceof Invalid) return json(e.status, { error: e.message });
      throw e;
    }
    if (r.wake) ctx.waitUntil(env.QUEUE.get(env.QUEUE.idFromName("main")).kick());
    ctx.waitUntil(recordUsage(db, now));
    console.log(JSON.stringify({ event: "enrich", path: new URL(req.url).pathname, enqueued: r.enqueued, status: r.status }));
    return json(r.status, r.body, r.headers);
  };
}

/** Converts Invalid into a 400/413 result; handlers stay plain functions for tests. */
export function handler(fn: Handler): Handler {
  return async (db, body, opts) => {
    try {
      return await fn(db, body, opts);
    } catch (e) {
      if (e instanceof Invalid) return { status: e.status, body: { error: e.message }, enqueued: 0 };
      throw e;
    }
  };
}

export const placeholders = (n: number) => Array.from({ length: n }, () => "?").join(",");
