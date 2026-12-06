/**
 * Last.fm top tags, only while the Pro account is active (E11). Tags under
 * weight 10 are noise; an autocorrected name that is another artist is null.
 */
import { artistMatches } from "../enrich/match";
import { getJson, qs, type Fetch } from "./http";

export async function lastfmTags(f: Fetch, key: string, name: string): Promise<{ tag: string; count: number }[] | null> {
  const res = await getJson<{ toptags?: { "@attr"?: { artist?: string }; tag?: { name: string; count: number | string }[] } }>(
    f,
    `https://ws.audioscrobbler.com/2.0/?${qs({ method: "artist.gettoptags", artist: name, autocorrect: 1, api_key: key, format: "json" })}`
  );
  const tt = res?.toptags;
  const corrected = tt?.["@attr"]?.artist ?? "";
  if (!tt || !artistMatches(name, corrected)) return null;
  return (tt.tag ?? []).map((t) => ({ tag: t.name, count: Number(t.count) })).filter((t) => t.count >= 10);
}
