/**
 * Wikidata (CC0): genres (P136) of the entity carrying this Deezer artist id (P2722)
 * or MusicBrainz id (P434). Both are exact statements, so no name guessing; the Deezer
 * id needs no MusicBrainz, which throttles per source IP.
 */
import { getJson, qs, type Fetch } from "./http";

const API = "https://www.wikidata.org/w/api.php";

type Claims = Record<string, { mainsnak?: { datavalue?: { value?: { id?: string } } } }[]>;

export type WdId = { deezerId: number } | { mbid: string };

export async function wdGenres(f: Fetch, id: WdId): Promise<{ genres: string[] } | null> {
  const statement = "deezerId" in id ? `P2722=${id.deezerId}` : `P434=${id.mbid}`;
  const s = await getJson<{ query?: { search?: { title: string }[] } }>(
    f,
    `${API}?${qs({ action: "query", list: "search", format: "json", srsearch: `haswbstatement:${statement}` })}`
  );
  const q = s?.query?.search?.[0]?.title;
  if (!q) return null;
  const e = await getJson<{ entities?: Record<string, { claims?: Claims }> }>(
    f,
    `${API}?${qs({ action: "wbgetentities", ids: q, props: "claims", format: "json" })}`
  );
  const ids = (e?.entities?.[q]?.claims?.P136 ?? []).map((c) => c.mainsnak?.datavalue?.value?.id).filter((x): x is string => !!x);
  if (ids.length === 0) return { genres: [] };
  const l = await getJson<{ entities?: Record<string, { labels?: { en?: { value: string } } }> }>(
    f,
    `${API}?${qs({ action: "wbgetentities", ids: ids.slice(0, 50).join("|"), props: "labels", languages: "en", format: "json" })}`
  );
  const genres = ids.map((id) => l?.entities?.[id]?.labels?.en?.value).filter((x): x is string => !!x);
  return { genres };
}
