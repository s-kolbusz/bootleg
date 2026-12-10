/**
 * Queue work (spec W5, W7): one item per call, raw facts into D1. The
 * Durable Object (EnrichQueue.ts) calls processOne from its alarm.
 *
 * Pacing is service-wide because there is a single queue object:
 * MusicBrainz ≥ 1.1 s between calls, Last.fm ≥ 0.5 s and ≤ 49 000 calls a
 * calendar month (E11). YouTube units are counted per Pacific day, when its
 * quota resets.
 */
import { artistKey } from "../../src/lib/extract/artist";
import { inChunks, type Db } from "../db/db";
import { cleanTag, cleanTitle, normKey } from "../enrich/match";
import { deezerArtist, deezerSimilar, deezerTrack } from "../sources/deezer";
import { QuotaError, SourceError, type Fetch } from "../sources/http";
import { lastfmTags } from "../sources/lastfm";
import { mbArtist } from "../sources/musicbrainz";
import { wdGenres } from "../sources/wikidata";
import { ytDurations } from "../sources/youtube";
import { TAXONOMY_VERSION } from "../taxonomy/data";
import { computeViews, sortTags, type Similar, type Tag } from "../taxonomy/view";

/** "mb": MusicBrainz and Wikidata asked again for an artist already stored, after MusicBrainz said 503. */
/** "videos": up to 50 video ids in one row (input = the list), keyed by the SHA-1 of the sorted ids. */
export type QueueKind = "artist" | "track" | "videos" | "mb";
export interface ArtistInput { name: string; channelIds: string[]; sampleTitles: string[] }
export interface TrackInput { artistKey: string; artistName: string; title: string }
export interface QueueItem { kind: QueueKind; key: string; input: unknown }
export interface QueueEnv { LASTFM_API_KEY?: string; YOUTUBE_API_KEY?: string }

const MINUTE = 60_000;
const DAY = 86_400_000;
const MAX_TRIES = 5;
const LASTFM_MONTHLY = 49_000;
const GAP = { musicbrainz: 1100, lastfm: 500 } as const;
/** MusicBrainz limits each source IP to ~1 request/s and refuses everything while over it; Workers share egress IPs. */
const MB_PAUSE = 60_000;
/** Rows written today (UTC) at which the queue sleeps until midnight; requests may write up to 95 000 (api/limits.ts). */
export const QUEUE_WRITE_LIMIT = 90_000;
const STALE_NOT_FOUND = 30 * DAY;
/** No compaction for this long while D1 holds older artist rows: the snapshot is falling behind. */
const SNAPSHOT_STALE = 10 * DAY;
const MB_MAX_TRIES = 8;
const MB_RETRY_BASE = 10 * MINUTE;
const MB_RETRY_CAP = 12 * 60 * MINUTE;

export class Pacer {
  private last: Record<string, number> = {};
  private until: Record<string, number> = {};
  constructor(
    private readonly now: () => number = Date.now,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))
  ) {}
  async wait(source: keyof typeof GAP): Promise<void> {
    const prev = this.last[source];
    if (prev !== undefined) {
      const left = prev + GAP[source] - this.now();
      if (left > 0) await this.sleep(left);
    }
    this.last[source] = this.now();
  }
  /** True while the source asked us to back off (503/429); callers skip it instead of waiting. */
  paused(source: keyof typeof GAP): boolean {
    return this.now() < (this.until[source] ?? 0);
  }
  /** A fetch that waits its turn before every call and pauses the source after a 503 or 429. */
  paced(source: keyof typeof GAP, f: Fetch, pauseMs = MB_PAUSE): Fetch {
    return async (url, init) => {
      await this.wait(source);
      const res = await f(url, init);
      if (res.status === 503 || res.status === 429) {
        const after = Number(res.headers.get("Retry-After"));
        this.until[source] = this.now() + Math.max(pauseMs, Number.isFinite(after) ? after * 1000 : 0);
      }
      return res;
    };
  }
}

// ---------------------------------------------------------------- time

function zoneParts(now: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(now));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour"), mi: get("minute"), s: get("second") };
}

export function pacificDay(now: number): string {
  const p = zoneParts(now, "America/Los_Angeles");
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

/** The next 00:00 in America/Los_Angeles, as UTC ms (when the YouTube quota resets). */
export function nextPacificMidnight(now: number): number {
  const p = zoneParts(now, "America/Los_Angeles");
  const offset = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(now / 1000) * 1000;
  return Date.UTC(p.y, p.m - 1, p.d + 1) - offset;
}

export const utcDay = (now: number) => new Date(now).toISOString().slice(0, 10);
export const nextUtcMidnight = (now: number) => Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate() + 1);

export async function bumpUsage(db: Db, day: string, metric: string, by = 1): Promise<void> {
  await db.run(
    "INSERT INTO usage (day, metric, value) VALUES (?, ?, ?) ON CONFLICT (day, metric) DO UPDATE SET value = value + excluded.value",
    day,
    metric,
    by
  );
}

export async function usage(db: Db, day: string, metric: string): Promise<number> {
  const r = await db.all<{ value: number }>("SELECT value FROM usage WHERE day = ? AND metric = ?", day, metric);
  return r[0]?.value ?? 0;
}

// ---------------------------------------------------------------- queue

/**
 * When kick() should set the alarm: now, unless one fires within a second
 * (the loop is running). A later alarm (waiting for a retry) or an overdue one
 * (lost after a restart) must not hold back new work.
 */
export function kickAlarmAt(current: number | null, now: number): number | null {
  if (current !== null && current >= now - 60_000 && current <= now + 1000) return null;
  return now;
}

/** Queue length lives in usage ('-', 'queue_size'): COUNT(*) would read every row (D1 bills rows read). */
const SIZE = ["-", "queue_size"] as const;

export async function queueSize(db: Db): Promise<number> {
  return usage(db, SIZE[0], SIZE[1]);
}

/** Adds the items not yet queued; returns how many were new. */
export async function enqueue(db: Db, items: QueueItem[], now = Date.now(), at = now): Promise<number> {
  const fresh = new Map<string, QueueItem>();
  for (const it of items) fresh.set(`${it.kind}\u0000${it.key}`, it);
  for (const kind of ["artist", "track", "videos", "mb"] as const) {
    const keys = [...fresh.values()].filter((i) => i.kind === kind).map((i) => i.key);
    for (const chunk of inChunks(keys, 99)) {
      const rows = await db.all<{ key: string }>(`SELECT key FROM queue WHERE kind = ? AND key IN (${chunk.map(() => "?").join(",")})`, kind, ...chunk);
      for (const r of rows) fresh.delete(`${kind}\u0000${r.key}`);
    }
  }
  if (fresh.size === 0) return 0;
  await db.batch([
    ...[...fresh.values()].map((it): [string, unknown[]] => [
      "INSERT OR IGNORE INTO queue (kind, key, input, tries, next_try) VALUES (?, ?, ?, 0, ?)",
      [it.kind, it.key, JSON.stringify(it.input), at],
    ]),
  ]);
  await bumpUsage(db, SIZE[0], SIZE[1], fresh.size);
  return fresh.size;
}

async function dequeue(db: Db, kind: QueueKind, keys: string[]): Promise<void> {
  await db.batch(keys.map((k): [string, unknown[]] => ["DELETE FROM queue WHERE kind = ? AND key = ?", [kind, k]]));
  await bumpUsage(db, SIZE[0], SIZE[1], -keys.length);
}

interface Row { kind: QueueKind; key: string; input: string; tries: number }

/** The queue's share of the free 100 000 rows written a day is used up: sleep until 00:00 UTC. */
export async function queueWritePaused(db: Db, now: number): Promise<boolean> {
  return (await usage(db, utcDay(now), "d1_rows_written")) >= QUEUE_WRITE_LIMIT;
}

export async function processOne(db: Db, f: Fetch, env: QueueEnv, pacer: Pacer, now = Date.now()): Promise<"done" | "idle" | "limit"> {
  if (await queueWritePaused(db, now)) return "limit";
  // a paused MusicBrainz must not burn the follow-ups' tries
  const list = ["artist", "track", ...(env.YOUTUBE_API_KEY ? ["videos"] : []), ...(pacer.paused("musicbrainz") ? [] : ["mb"])];
  // one due item per kind through the primary key (kind, key): D1 bills every row a query
  // touches, and a scan or sort of a 47 000-item queue per pick would burn the day's reads
  let row: (Row & { next_try: number }) | undefined;
  for (const kind of [...list].sort()) {
    const [r] = await db.all<Row & { next_try: number }>("SELECT kind, key, input, tries, next_try FROM queue WHERE kind = ? AND next_try <= ? LIMIT 1", kind, now);
    if (r && (!row || r.next_try < row.next_try)) row = r;
  }
  if (!row) return "idle";
  try {
    if (row.kind === "videos") return await processVideos(db, f, env.YOUTUBE_API_KEY!, row, now);
    if (row.kind === "artist") await processArtist(db, f, env, pacer, row, now);
    else if (row.kind === "mb") await processMb(db, f, pacer, row, now);
    else await processTrack(db, f, row, now);
    await dequeue(db, row.kind, [row.key]);
    return "done";
  } catch (e) {
    // temporary failures and bugs alike back off, so one bad item never spins the queue
    if (!(e instanceof SourceError)) console.log(JSON.stringify({ event: "queue-item-error", kind: row.kind, message: String(e).slice(0, 200) }));
    const tries = row.tries + 1;
    if (row.kind === "mb") {
      // the artist is already stored from the other sources; MusicBrainz just did not answer
      if (tries >= MB_MAX_TRIES) await dequeue(db, row.kind, [row.key]);
      else await db.run("UPDATE queue SET tries = ?, next_try = ? WHERE kind = ? AND key = ?", tries, now + Math.min(MB_RETRY_CAP, 2 ** (tries - 1) * MB_RETRY_BASE), row.kind, row.key);
      return "done";
    }
    if (tries >= MAX_TRIES) {
      await giveUp(db, row, now);
      await dequeue(db, row.kind, [row.key]);
    } else {
      await db.run("UPDATE queue SET tries = ?, next_try = ? WHERE kind = ? AND key = ?", tries, now + 2 ** tries * MINUTE, row.kind, row.key);
    }
    return "done";
  }
}

async function giveUp(db: Db, row: Row, now: number): Promise<void> {
  const input = JSON.parse(row.input);
  if (row.kind === "artist") {
    await db.run(
      "INSERT OR REPLACE INTO artists (key, name, status, checked_at) VALUES (?, ?, 'not-found', ?)",
      row.key,
      (input as ArtistInput).name,
      now
    );
  } else if (row.kind === "track") {
    const t = input as TrackInput;
    await db.run(
      "INSERT OR REPLACE INTO tracks (artist_key, title_key, title, status, checked_at) VALUES (?, ?, ?, 'not-found', ?)",
      t.artistKey,
      trackTitleKey(t.title),
      t.title,
      now
    );
  }
}

export const trackTitleKey = (title: string) => normKey(cleanTitle(title));

async function processArtist(db: Db, f: Fetch, env: QueueEnv, pacer: Pacer, row: Row, now: number): Promise<void> {
  const input = JSON.parse(row.input) as ArtistInput;
  // Wikidata and Last.fm: earlier tries back off and retry for the full set;
  // the last try keeps what the other sources gave.
  const lastTry = row.tries + 1 >= MAX_TRIES;
  const soft = async <T>(call: () => Promise<T>): Promise<T | null> => {
    try {
      return await call();
    } catch (e) {
      if (lastTry && e instanceof SourceError) return null;
      throw e;
    }
  };
  const dz = await deezerArtist(f, input.name, input.sampleTitles);
  const similar = dz ? await deezerSimilar(f, dz.id) : [];
  // MusicBrainz throttles per source IP: when it refuses (or is paused after
  // refusing), store the rest now and ask it again later in an "mb" item.
  let mbLater = pacer.paused("musicbrainz");
  let mb: Awaited<ReturnType<typeof mbArtist>> = null;
  if (!mbLater) {
    try {
      mb = await mbArtist(pacer.paced("musicbrainz", f), input.name, input.sampleTitles);
    } catch (e) {
      if (!(e instanceof SourceError)) throw e;
      mbLater = true;
    }
  }
  // Wikidata through the Deezer id (an ambiguous Deezer match may be the wrong artist), else the MusicBrainz id
  let wd = dz?.status === "ok" ? await soft(() => wdGenres(f, { deezerId: dz.id })) : null;
  if (!wd && mb) wd = await soft(() => wdGenres(f, { mbid: mb.mbid }));

  let lf: { tag: string; count: number }[] | null = null;
  const month = utcDay(now).slice(0, 7);
  if (env.LASTFM_API_KEY && (await usage(db, month, "lastfm_calls")) < LASTFM_MONTHLY) {
    lf = await soft(() => lastfmTags(pacer.paced("lastfm", f), env.LASTFM_API_KEY!, input.name));
    await bumpUsage(db, month, "lastfm_calls");
  }

  const status = dz?.status ?? (mb ? "ok" : "not-found");
  const tags: Tag[] = [];
  const add = (source: string, tag: string, weight: number) => {
    const c = cleanTag(tag, input.name);
    if (c && !tags.some(([s, t]) => s === source && t === c)) tags.push([source, c, weight]);
  };
  for (const t of mb?.tags ?? []) add("musicbrainz", t.tag, 1);
  for (const g of wd?.genres ?? []) add("wikidata", g.replace(/ music$/, ""), 1);
  for (const t of lf ?? []) add("lastfm", t.tag, t.count / 100);
  const name = dz?.name ?? input.name;
  const facts = { key: row.key, name, tags: JSON.stringify(sortTags(tags)), similar: JSON.stringify(similar.map((n): Similar => [artistKey(n), n])) };
  // the view is computed now and stored in the same row: one written row per artist (schema 0002)
  const view = (await computeViews(db, [facts])).get(row.key)!;

  const stmts: [string, unknown[]][] = [
    [
      "INSERT OR REPLACE INTO artists (key, name, deezer_id, mb_id, image, fans, country, status, checked_at, tags, similar, view, view_version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [row.key, name, dz?.id ?? null, mb?.mbid ?? null, dz?.image ?? null, dz?.fans ?? null, mb?.country ?? null, status, now, facts.tags, facts.similar, JSON.stringify(view), TAXONOMY_VERSION],
    ],
    ...Object.entries(dz?.tracks ?? {}).map(([title, t]): [string, unknown[]] => [
      "INSERT OR REPLACE INTO tracks (artist_key, title_key, title, album, cover, duration_sec, release_year, guests, status, checked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ok', ?)",
      [row.key, trackTitleKey(title), title, t.album, t.cover, t.durationSec, t.releaseYear, JSON.stringify(t.guests), now],
    ]),
  ];
  if (status === "ok") {
    for (const ch of input.channelIds) stmts.push(["INSERT OR REPLACE INTO channels (channel_id, artist_key) VALUES (?, ?)", [ch, row.key]]);
  }
  await db.batch(stmts);
  if (mbLater) await enqueue(db, [{ kind: "mb", key: row.key, input }], now, now + MB_RETRY_BASE);
}

/** The deferred MusicBrainz + Wikidata part of an artist; a 503 throws and the item backs off. */
async function processMb(db: Db, f: Fetch, pacer: Pacer, row: Row, now: number): Promise<void> {
  if (pacer.paused("musicbrainz")) throw new SourceError("musicbrainz paused");
  const input = JSON.parse(row.input) as ArtistInput;
  const mb = await mbArtist(pacer.paced("musicbrainz", f), input.name, input.sampleTitles);
  if (!mb) return;
  const [cur] = await db.all<{ name: string; tags: string; similar: string }>("SELECT name, tags, similar FROM artists WHERE key = ?", row.key);
  if (!cur) return;
  const old = JSON.parse(cur.tags) as Tag[];
  // genres Wikidata already gave through the Deezer id stay; ask it by the MusicBrainz id only when it gave none
  const wd = old.some(([s]) => s === "wikidata") ? null : await wdGenres(f, { mbid: mb.mbid });
  const fresh: Tag[] = [];
  for (const t of mb.tags) {
    const c = cleanTag(t.tag, input.name);
    if (c && !fresh.some(([s, x]) => s === "musicbrainz" && x === c)) fresh.push(["musicbrainz", c, 1]);
  }
  for (const g of wd?.genres ?? []) {
    const c = cleanTag(g.replace(/ music$/, ""), input.name);
    if (c && !fresh.some(([s, x]) => s === "wikidata" && x === c)) fresh.push(["wikidata", c, 1]);
  }
  const kept = old.filter(([s]) => s !== "musicbrainz" && (s !== "wikidata" || !wd));
  const tags = JSON.stringify(sortTags([...kept, ...fresh]));
  // the cached view was built without these tags
  const view = (await computeViews(db, [{ key: row.key, name: cur.name, tags, similar: cur.similar }])).get(row.key)!;
  // checked_at moves: a compaction that copied the row before this answer leaves it in D1 for the next one
  await db.run(
    "UPDATE artists SET mb_id = ?, country = ?, status = CASE WHEN status = 'not-found' THEN 'ok' ELSE status END, checked_at = ?, tags = ?, view = ?, view_version = ? WHERE key = ?",
    mb.mbid,
    mb.country,
    now,
    tags,
    JSON.stringify(view),
    TAXONOMY_VERSION,
    row.key
  );
}

async function processTrack(db: Db, f: Fetch, row: Row, now: number): Promise<void> {
  const t = JSON.parse(row.input) as TrackInput;
  const hit = await deezerTrack(f, t.artistName, t.title);
  await db.run(
    "INSERT OR REPLACE INTO tracks (artist_key, title_key, title, album, cover, duration_sec, release_year, guests, status, checked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    t.artistKey,
    trackTitleKey(t.title),
    t.title,
    hit?.album ?? null,
    hit?.cover ?? null,
    hit?.durationSec ?? null,
    hit?.releaseYear ?? null,
    JSON.stringify(hit?.guests ?? []),
    hit ? "ok" : "not-found",
    now
  );
}

async function processVideos(db: Db, f: Fetch, key: string, row: Row, now: number): Promise<"done" | "limit"> {
  const ids = JSON.parse(row.input) as string[];
  let found: Record<string, number>;
  try {
    found = await ytDurations(f, key, ids);
  } catch (e) {
    if (!(e instanceof QuotaError)) throw e;
    await db.run("UPDATE queue SET next_try = ? WHERE kind = 'videos' AND key = ?", nextPacificMidnight(now), row.key);
    await db.run("INSERT OR IGNORE INTO usage (day, metric, value) VALUES (?, 'youtube_limit', 1)", pacificDay(now));
    return "limit";
  }
  await bumpUsage(db, pacificDay(now), "youtube_units");
  // a video YouTube does not return (deleted, private) is stored as 0: known, without a length
  await db.batch(ids.map((id): [string, unknown[]] => ["INSERT OR REPLACE INTO videos (id, duration_sec, fetched_at) VALUES (?, ?, ?)", [id, found[id] ?? 0, now]]));
  await dequeue(db, "videos", [row.key]);
  return "done";
}

/** Queue rows for video ids: 50 to a row, keyed by the SHA-1 of the sorted ids; ids already queued are skipped. */
export async function videoBatches(db: Db, ids: string[]): Promise<QueueItem[]> {
  if (ids.length === 0) return [];
  // one read of the queued ids per request (≈ one row per 50 queued videos), not one per chunk of the request
  const queued = new Set((await db.all<{ id: string }>("SELECT j.value AS id FROM queue q, json_each(q.input) j WHERE q.kind = 'videos'")).map((r) => r.id));
  const todo = [...new Set(ids)].filter((id) => !queued.has(id)).sort();
  const out: QueueItem[] = [];
  for (const batch of inChunks(todo, 50)) {
    const h = new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(batch.join(","))));
    out.push({ kind: "videos", key: [...h].map((b) => b.toString(16).padStart(2, "0")).join(""), input: batch });
  }
  return out;
}

// ---------------------------------------------------------------- daily cleanup

/**
 * Once a day: delete video lengths older than 30 days (YouTube terms, E12) and
 * log when a daily limit held three days in a row (E8: Sebastian decides).
 */
export async function cleanup(db: Db, now: number, log: (line: string) => void = console.log): Promise<void> {
  await db.run("DELETE FROM videos WHERE fetched_at < ?", now - 30 * DAY);
  // a not-found older than 30 days is asked again anyway; until then the row only takes space
  await db.run("DELETE FROM artists WHERE status = 'not-found' AND checked_at < ?", now - STALE_NOT_FOUND);
  await db.run("DELETE FROM tracks WHERE status = 'not-found' AND checked_at < ?", now - STALE_NOT_FOUND);
  // daily recount keeps the queue size counter honest (one full read a day)
  await db.run("INSERT OR REPLACE INTO usage (day, metric, value) VALUES (?, ?, (SELECT COUNT(*) FROM queue))", ...SIZE);
  const streak = async (metric: string, dayOf: (t: number) => string) => {
    for (let i = 0; i < 3; i++) if ((await usage(db, dayOf(now - i * DAY), metric)) === 0) return false;
    return true;
  };
  if (await streak("youtube_limit", pacificDay)) log(JSON.stringify({ event: "limit-streak", kind: "youtube", days: 3 }));
  if (await streak("cloudflare_limit", utcDay)) log(JSON.stringify({ event: "limit-streak", kind: "cloudflare", days: 3 }));
  // the weekly compaction (scripts/memory-compact.ts) marks its run in usage; old artist rows and no mark = it stopped
  const [g] = await db.all<{ last: string | null; oldest: number | null }>(
    "SELECT (SELECT MAX(day) FROM usage WHERE metric = 'compacted') AS last, (SELECT MIN(checked_at) FROM artists WHERE key NOT IN (SELECT key FROM queue WHERE kind = 'mb')) AS oldest"
  );
  if (g?.oldest != null && g.oldest < now - SNAPSHOT_STALE && (g.last === null || g.last < utcDay(now - SNAPSHOT_STALE))) {
    log(JSON.stringify({ event: "snapshot-stale", oldestDays: Math.floor((now - g.oldest) / DAY) }));
  }
  const written = await usage(db, utcDay(now - DAY), "d1_rows_written");
  log(JSON.stringify({ event: "d1-daily", sizeMb: db.sizeBytes() === null ? null : Math.round(db.sizeBytes()! / 1e5) / 10, writtenYesterday: written, freeSizeMb: 500 }));
}
