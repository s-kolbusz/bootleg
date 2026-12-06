/**
 * Synthetic source responses shaped like the real APIs (no real user data).
 * fakeFetch answers by the first route whose pattern the URL contains.
 */
import type { Fetch } from "../http";

export type Route = [pattern: string | RegExp, body: unknown, status?: number];

export function fakeFetch(routes: Route[]): Fetch & { calls: string[] } {
  const calls: string[] = [];
  const f = async (url: string) => {
    calls.push(url);
    const hit = routes.find(([p]) => (typeof p === "string" ? url.includes(p) : p.test(url)));
    if (!hit) return new Response("not found", { status: 404 });
    return new Response(JSON.stringify(hit[1]), { status: hit[2] ?? 200, headers: { "content-type": "application/json" } });
  };
  return Object.assign(f, { calls });
}

export const DEEZER_DEFAULT_PICTURE = "https://e-cdns-images.dzcdn.net/images/artist//1000x1000-000000-80-0-0.jpg";

export const deezerArtistSearch = (artists: { id: number; name: string; pic?: string; fans?: number }[]) => ({
  data: artists.map((a) => ({
    id: a.id,
    name: a.name,
    picture_xl: a.pic ?? `https://e-cdns-images.dzcdn.net/images/artist/${a.id}abc/1000x1000.jpg`,
    nb_fan: a.fans ?? 100,
  })),
});

export const deezerTrackSearch = (tracks: { id: number; title: string; artistId: number; artist: string; duration?: number }[]) => ({
  data: tracks.map((t) => ({
    id: t.id,
    title: t.title,
    duration: t.duration ?? 200,
    artist: { id: t.artistId, name: t.artist },
    album: { title: `${t.title} (album)`, cover_xl: `https://e-cdns-images.dzcdn.net/images/cover/${t.id}/1000x1000.jpg` },
  })),
});

export const deezerTrackDetail = (id: number, artistId: number, artist: string, guests: string[] = []) => ({
  id,
  duration: 201,
  release_date: "2021-05-14",
  artist: { id: artistId, name: artist },
  album: { title: "Album", cover_xl: `https://e-cdns-images.dzcdn.net/images/cover/${id}/1000x1000.jpg` },
  contributors: [{ id: artistId, name: artist, role: "Main" }, ...guests.map((g, i) => ({ id: 9000 + i, name: g, role: "Main" }))],
});
