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

const SPARQL = "https://query.wikidata.org/sparql";

/**
 * Genre labels for many Deezer artist ids in one SPARQL query (the bulk backfill;
 * the per-artist search above is the queue's path). An id missing from the map has
 * no Wikidata entity; an id two entities claim is left out, it may be the wrong artist.
 */
export async function wdGenresByDeezer(f: Fetch, ids: number[]): Promise<Map<number, string[]>> {
  const query = `SELECT ?dz ?item ?gLabel WHERE { VALUES ?dz { ${ids.map((id) => `"${id}"`).join(" ")} } ?item wdt:P2722 ?dz . OPTIONAL { ?item wdt:P136 ?g . ?g rdfs:label ?gLabel FILTER(lang(?gLabel) = "en") } }`;
  type B = { dz: { value: string }; item: { value: string }; gLabel?: { value: string } };
  const res = await getJson<{ results?: { bindings?: B[] } }>(f, `${SPARQL}?${qs({ query, format: "json" })}`);
  const items = new Map<number, Set<string>>();
  const genres = new Map<number, string[]>();
  for (const b of res?.results?.bindings ?? []) {
    const id = Number(b.dz.value);
    items.set(id, (items.get(id) ?? new Set()).add(b.item.value));
    const g = genres.get(id) ?? [];
    if (b.gLabel && !g.includes(b.gLabel.value)) g.push(b.gLabel.value);
    genres.set(id, g);
  }
  for (const [id, s] of items) if (s.size > 1) genres.delete(id);
  return genres;
}
