/**
 * MusicBrainz: tags and country (supplementary data: CC BY-NC-SA, credit
 * required). Verified through a recording as in fetch_mb_verified_tags; the
 * fallback name search needs a score ≥ 95 and is marked unverified. Pacing
 * (1 request/s for the whole service) is the queue's job, not this module's.
 */
import { artistMatches, cleanTag, cleanTitle } from "../enrich/match";
import { getJson, qs, type Fetch } from "./http";

const API = "https://musicbrainz.org/ws/2";

export interface MbArtist {
  mbid: string;
  verified: boolean;
  country: string | null;
  tags: { tag: string; count: number }[];
}

const quote = (s: string) => s.replace(/"/g, "");

export async function mbArtist(f: Fetch, name: string, sampleTitles: string[]): Promise<MbArtist | null> {
  let mbid: string | null = null;
  let verified = false;
  for (const title of sampleTitles.slice(0, 1)) {
    const query = `recording:"${quote(cleanTitle(title))}" AND artist:"${quote(name)}"`;
    const res = await getJson<{ recordings?: { "artist-credit"?: { artist?: { id: string; name: string } }[] }[] }>(
      f,
      `${API}/recording?${qs({ query, limit: 3, fmt: "json" })}`
    );
    for (const rec of res?.recordings ?? []) {
      const hit = (rec["artist-credit"] ?? []).find((c) => c.artist && artistMatches(name, c.artist.name));
      if (hit?.artist) {
        mbid = hit.artist.id;
        verified = true;
        break;
      }
    }
  }
  if (!mbid) {
    const res = await getJson<{ artists?: { id: string; name: string; score?: number }[] }>(
      f,
      `${API}/artist?${qs({ query: `artist:"${quote(name)}"`, limit: 3, fmt: "json" })}`
    );
    mbid = (res?.artists ?? []).find((a) => (a.score ?? 0) >= 95 && artistMatches(name, a.name))?.id ?? null;
  }
  if (!mbid) return null;
  const a = await getJson<{ country?: string | null; tags?: { name: string; count: number }[] }>(
    f,
    `${API}/artist/${mbid}?${qs({ inc: "tags+genres", fmt: "json" })}`
  );
  const tags: { tag: string; count: number }[] = [];
  for (const t of [...(a?.tags ?? [])].sort((x, y) => y.count - x.count)) {
    const c = cleanTag(t.name, name);
    if (c && !tags.some((x) => x.tag === c)) tags.push({ tag: c, count: t.count });
  }
  return { mbid, verified, country: a?.country ?? null, tags };
}
