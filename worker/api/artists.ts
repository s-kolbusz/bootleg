/**
 * POST /api/enrich/artists (spec W4.2): known artists answer at once with the
 * view for the current taxonomy version (computed from raw facts on first
 * ask, then cached in artist_view); the rest go to the queue.
 */
import { inChunks, type Db } from "../db/db";
import type { ArtistInput } from "../queue/process";
import { resolveArtist, type ArtistView } from "../taxonomy/resolve";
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

export interface ArtistRow { key: string; name: string; image: string | null; fans: number | null; status: ArtistInfo["status"]; checked_at: number }

/** `cache` false over the write budget: views are computed but not stored. */
export async function viewsFor(db: Db, rows: ArtistRow[], version: string, cache = true): Promise<Map<string, ArtistView>> {
  const views = new Map<string, ArtistView>();
  for (const chunk of inChunks(rows.map((r) => r.key), 99)) {
    const got = await db.all<{ artist_key: string; view: string }>(
      `SELECT artist_key, view FROM artist_view WHERE taxonomy_version = ? AND artist_key IN (${placeholders(chunk.length)})`,
      version,
      ...chunk
    );
    for (const g of got) views.set(g.artist_key, JSON.parse(g.view));
  }
  const missing = rows.filter((r) => !views.has(r.key));
  if (missing.length === 0) return views;

  const keys = missing.map((r) => r.key);
  const tags = new Map<string, { source: string; tag: string; count: number }[]>();
  const similar = new Map<string, string[]>();
  for (const chunk of inChunks(keys, 99)) {
    for (const t of await db.all<{ artist_key: string; source: string; tag: string; weight: number }>(
      `SELECT artist_key, source, tag, weight FROM artist_tags WHERE artist_key IN (${placeholders(chunk.length)})`,
      ...chunk
    )) {
      // stored weight is count/100 for Last.fm (task 4); resolveArtist expects the raw count
      const count = t.source === "lastfm" ? t.weight * 100 : t.weight;
      tags.set(t.artist_key, [...(tags.get(t.artist_key) ?? []), { source: t.source, tag: t.tag, count }]);
    }
    for (const s of await db.all<{ artist_key: string; similar_key: string }>(
      `SELECT artist_key, similar_key FROM artist_similar WHERE artist_key IN (${placeholders(chunk.length)}) ORDER BY rank`,
      ...chunk
    )) similar.set(s.artist_key, [...(similar.get(s.artist_key) ?? []), s.similar_key]);
  }
  const simKeys = [...new Set([...similar.values()].flat())];
  const simTags = new Map<string, { tag: string; count: number }[]>();
  for (const chunk of inChunks(simKeys, 99)) {
    for (const t of await db.all<{ artist_key: string; tag: string; weight: number }>(
      `SELECT artist_key, tag, weight FROM artist_tags WHERE artist_key IN (${placeholders(chunk.length)})`,
      ...chunk
    )) simTags.set(t.artist_key, [...(simTags.get(t.artist_key) ?? []), { tag: t.tag, count: t.weight }]);
  }

  const writes: [string, unknown[]][] = [];
  for (const r of missing) {
    const view = resolveArtist({
      key: r.key,
      name: r.name,
      tags: tags.get(r.key) ?? [],
      similar: (similar.get(r.key) ?? []).map((k) => ({ tags: simTags.get(k) ?? [] })).filter((s) => s.tags.length > 0),
    });
    views.set(r.key, view);
    writes.push(["INSERT OR REPLACE INTO artist_view (artist_key, taxonomy_version, view) VALUES (?, ?, ?)", [r.key, version, JSON.stringify(view)]]);
  }
  if (cache) await db.batch(writes);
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
    rows.push(...(await db.all<ArtistRow>(`SELECT key, name, image, fans, status, checked_at FROM artists WHERE key IN (${placeholders(chunk.length)})`, ...chunk)));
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
