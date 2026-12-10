/**
 * POST /api/enrich/artists (spec W4.2): known artists answer at once with the
 * view for the current taxonomy version (computed from raw facts on first
 * ask, then cached in the artist row: view, view_version); the rest go to the queue.
 */
import { inChunks, type Db } from "../db/db";
import type { ArtistInput } from "../queue/process";
import type { ArtistView } from "../taxonomy/resolve";
import { computeViews } from "../taxonomy/view";
import { handler, isText, list, need, ok, placeholders, queueMissing, STALE } from "./common";
import { limitFor, writeLimitFor } from "./limits";
import type { ArtistInfo, ArtistItem, ArtistsResponse } from "./types";

const CHANNEL = /^[A-Za-z0-9_-]{1,64}$/;

function parse(raw: unknown): ArtistItem {
  const o = (raw ?? {}) as Record<string, unknown>;
  need(isText(o.key) && isText(o.name), "key and name: text up to 200 characters");
  const channelIds = o.channelIds ?? [];
  const sampleTitles = o.sampleTitles ?? [];
  need(Array.isArray(channelIds) && channelIds.length <= 10 && channelIds.every((c) => typeof c === "string" && CHANNEL.test(c)), "channelIds");
  need(Array.isArray(sampleTitles) && sampleTitles.length <= 3 && sampleTitles.every(isText), "sampleTitles: up to 3 texts");
  return { key: o.key as string, name: o.name as string, channelIds: channelIds as string[], sampleTitles: sampleTitles as string[] };
}

export interface ArtistRow {
  key: string;
  name: string;
  image: string | null;
  fans: number | null;
  status: ArtistInfo["status"];
  checked_at: number;
  tags: string;
  similar: string;
  view: string | null;
  view_version: string | null;
}
export const ARTIST_COLUMNS = "key, name, image, fans, status, checked_at, tags, similar, view, view_version";

/** The view cached in the row when it is of this version, else computed; `cache` false over the write budget. */
export async function viewsFor(db: Db, rows: ArtistRow[], version: string, cache = true): Promise<Map<string, ArtistView>> {
  const views = new Map<string, ArtistView>();
  for (const r of rows) if (r.view && r.view_version === version) views.set(r.key, JSON.parse(r.view));
  const missing = rows.filter((r) => !views.has(r.key));
  if (missing.length === 0) return views;
  const fresh = await computeViews(db, missing);
  for (const [k, v] of fresh) views.set(k, v);
  if (cache) {
    await db.batch(missing.map((r): [string, unknown[]] => ["UPDATE artists SET view = ?, view_version = ? WHERE key = ?", [JSON.stringify(fresh.get(r.key)), version, r.key]]));
  }
  return views;
}

export const artists = handler(async (db, body, opts) => {
  const version = opts.version!;
  const items = list(body, "items", opts).map(parse);
  const limit = await limitFor(db, opts.now);
  const writeLimit = await writeLimitFor(db, opts.now);
  if (limit?.kind === "cloudflare") {
    return ok({ taxonomyVersion: version, done: [], pending: items.map((i) => i.key), limit } satisfies ArtistsResponse);
  }

  const byKey = new Map(items.map((i) => [i.key, i]));
  const rows: ArtistRow[] = [];
  for (const chunk of inChunks([...byKey.keys()], 99)) {
    rows.push(...(await db.all<ArtistRow>(`SELECT ${ARTIST_COLUMNS} FROM artists WHERE key IN (${placeholders(chunk.length)})`, ...chunk)));
  }
  // a not-found older than 30 days gets one more look (sources learn new artists)
  const fresh = rows.filter((r) => !(r.status === "not-found" && r.checked_at < opts.now - STALE));
  const views = await viewsFor(db, fresh, version, !writeLimit);
  const done: ArtistInfo[] = fresh.map((r) => ({
    key: r.key,
    name: r.name,
    image: r.image,
    fans: r.fans,
    ...views.get(r.key)!,
    status: r.status,
  }));

  const doneKeys = new Set(done.map((d) => d.key));
  // a known artist may come as a bare key (the client sends those like decoys): ask the sources under its stored name
  const storedName = new Map(rows.map((r) => [r.key, r.name]));
  const pending = [...byKey.keys()].filter((k) => !doneKeys.has(k));
  const q = await queueMissing(
    db,
    pending.map((k) => {
      const i = byKey.get(k)!;
      return { kind: "artist" as const, key: k, input: { name: storedName.get(k) ?? i.name, channelIds: i.channelIds, sampleTitles: i.sampleTitles } satisfies ArtistInput };
    }), opts, writeLimit);
  const res: ArtistsResponse = { taxonomyVersion: version, done, pending, limit: limit ?? q.limit ?? null };
  if (pending.length > 0) res.retryAfterSec = q.retryAfterSec;
  return ok(res, q.enqueued, pending.length > 0);
});
