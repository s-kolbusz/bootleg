/**
 * Deezer: artist photo, fans, similar artists; per track album, cover, length
 * and guests (D23). Verified as in the Python pipeline: a known track decides
 * between namesakes; without one, a single matching candidate is accepted and
 * several make the result ambiguous, with no photo (spec W5).
 */
import { artistMatches, cleanTitle } from "../enrich/match";
import { getJson, qs, type Fetch } from "./http";

const API = "https://api.deezer.com";

export interface DeezerTrack {
  artistId: number;
  album: string | null;
  cover: string | null;
  durationSec: number | null;
  releaseYear: number | null;
  guests: string[];
}

export interface DeezerArtist {
  id: number;
  name: string;
  image: string | null;
  fans: number;
  status: "ok" | "ambiguous";
  /** Tracks found while verifying, by the requested title. */
  tracks: Record<string, DeezerTrack>;
}

interface ArtistHit { id: number; name: string; picture_xl?: string; picture_big?: string; nb_fan?: number }
interface TrackHit { id: number; title: string; duration?: number; artist?: { id: number; name: string }; album?: { title?: string; cover_xl?: string } }
interface TrackDetail extends TrackHit { release_date?: string; album?: TrackHit["album"] & { release_date?: string }; contributors?: { id: number; name: string }[] }

const yearOf = (date?: string) => {
  const y = Number(date?.slice(0, 4));
  return y >= 1900 && y <= 2100 ? y : null;
};

/** Deezer's placeholder picture has an empty hash: .../images/artist//... */
const photo = (a: ArtistHit) => {
  const url = a.picture_xl ?? a.picture_big ?? null;
  return url && !url.includes("/artist//") ? url : null;
};

export async function deezerTrack(f: Fetch, artist: string, title: string): Promise<DeezerTrack | null> {
  const q = `${artist} ${cleanTitle(title)}`.trim();
  const res = await getJson<{ data?: TrackHit[] }>(f, `${API}/search/track?${qs({ q, limit: 5 })}`);
  const hit = (res?.data ?? []).find((t) => t.artist && artistMatches(artist, t.artist.name));
  if (!hit?.artist) return null;
  const detail: TrackDetail = (await getJson<TrackDetail>(f, `${API}/track/${hit.id}`)) ?? hit;
  const mainId = hit.artist.id;
  return {
    artistId: mainId,
    album: detail.album?.title ?? hit.album?.title ?? null,
    cover: detail.album?.cover_xl ?? hit.album?.cover_xl ?? null,
    durationSec: detail.duration || hit.duration || null,
    releaseYear: yearOf(detail.release_date) ?? yearOf(detail.album?.release_date),
    guests: (detail.contributors ?? []).filter((c) => c.id !== mainId).map((c) => c.name),
  };
}

export async function deezerArtist(f: Fetch, name: string, sampleTitles: string[]): Promise<DeezerArtist | null> {
  const res = await getJson<{ data?: ArtistHit[] }>(f, `${API}/search/artist?${qs({ q: name, limit: 5 })}`);
  const candidates = (res?.data ?? []).filter((a) => artistMatches(name, a.name));

  const tracks: Record<string, DeezerTrack> = {};
  let confirmed: number | null = null;
  for (const title of sampleTitles.slice(0, 3)) {
    const t = await deezerTrack(f, name, title);
    if (!t) continue;
    tracks[title] = t;
    confirmed ??= t.artistId;
  }

  if (confirmed !== null) {
    const known = candidates.find((a) => a.id === confirmed) ?? (await getJson<ArtistHit>(f, `${API}/artist/${confirmed}`));
    if (known) return { id: known.id, name: known.name, image: photo(known), fans: known.nb_fan ?? 0, status: "ok", tracks };
  }
  if (candidates.length === 1) {
    const a = candidates[0];
    return { id: a.id, name: a.name, image: photo(a), fans: a.nb_fan ?? 0, status: "ok", tracks };
  }
  if (candidates.length > 1) {
    const a = candidates[0];
    return { id: a.id, name: a.name, image: null, fans: 0, status: "ambiguous", tracks };
  }
  return null;
}

export async function deezerSimilar(f: Fetch, artistId: number): Promise<string[]> {
  const res = await getJson<{ data?: { name: string }[] }>(f, `${API}/artist/${artistId}/related?${qs({ limit: 10 })}`);
  return (res?.data ?? []).slice(0, 10).map((a) => a.name);
}
