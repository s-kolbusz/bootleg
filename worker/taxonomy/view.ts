/**
 * The genre view of an artist from its raw facts (E3), from the JSON columns of
 * schema 0002: tags [[source, tag, weight]] by source and tag, similar [[key, name]]
 * by rank. Similar artists lend their tags, read from their own rows.
 */
import { inChunks, type Db } from "../db/db";
import { resolveArtist, type ArtistView } from "./resolve";

export type Tag = [source: string, tag: string, weight: number];
export type Similar = [key: string, name: string];
export interface ArtistFacts { key: string; name: string; tags: string; similar: string }

/** Tags in the order the view expects (the order of the old artist_tags key: source, tag). */
export const sortTags = (tags: Tag[]): Tag[] => [...tags].sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) : a[0] < b[0] ? -1 : 1));

/** Views for the given artists; one read of the similar artists' tags per 99 keys. */
export async function computeViews(db: Db, rows: ArtistFacts[]): Promise<Map<string, ArtistView>> {
  const parsed = rows.map((r) => ({ ...r, t: JSON.parse(r.tags) as Tag[], s: JSON.parse(r.similar) as Similar[] }));
  const simKeys = [...new Set(parsed.flatMap((p) => p.s.map(([k]) => k)))];
  const simTags = new Map<string, Tag[]>();
  for (const chunk of inChunks(simKeys, 99)) {
    for (const r of await db.all<{ key: string; tags: string }>(`SELECT key, tags FROM artists WHERE key IN (${chunk.map(() => "?").join(",")})`, ...chunk)) {
      simTags.set(r.key, JSON.parse(r.tags));
    }
  }
  const views = new Map<string, ArtistView>();
  for (const p of parsed) {
    views.set(
      p.key,
      resolveArtist({
        key: p.key,
        name: p.name,
        // stored weight is count/100 for Last.fm; resolveArtist expects the raw count
        tags: p.t.map(([source, tag, weight]) => ({ source, tag, count: source === "lastfm" ? weight * 100 : weight })),
        similar: p.s
          .map(([k]) => ({ tags: (simTags.get(k) ?? []).map(([, tag, weight]) => ({ tag, count: weight })) }))
          .filter((s) => s.tags.length > 0),
      })
    );
  }
  return views;
}
