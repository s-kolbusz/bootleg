/**
 * HTTP side of the enrichment client (spec W4). Names travel only in POST
 * bodies. Errors carry the status so the client can tell a retryable failure
 * (429, 5xx, no network = 0) from a bug (400, 413).
 */
import type {
  ArtistItem,
  ArtistsResponse,
  KnownResponse,
  TrackItem,
  TracksResponse,
  VideosResponse,
} from "../../../worker/api/types";

export type { ArtistInfo, ArtistItem, ArtistsResponse, KnownResponse, Limit, TrackInfo, TrackItem, TracksResponse, VideosResponse } from "../../../worker/api/types";

export class ApiError extends Error {
  constructor(readonly status: number, message = `enrich api ${status}`) {
    super(message);
  }
  get retryable(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

export interface EnrichApi {
  /** The whole list of known keys, all parts joined. `fresh` goes past the browser's HTTP cache (the answer is cached for an hour). */
  known(opts?: { fresh?: boolean }): Promise<KnownResponse>;
  artists(items: ArtistItem[]): Promise<ArtistsResponse>;
  tracks(items: TrackItem[]): Promise<TracksResponse>;
  videos(ids: string[]): Promise<VideosResponse>;
}

export function httpApi(base = "", f: typeof fetch = (...a) => fetch(...a)): EnrichApi {
  const call = async <T>(path: string, init?: RequestInit): Promise<T> => {
    let res: Response;
    try {
      res = await f(`${base}/api/enrich/${path}`, init);
    } catch {
      throw new ApiError(0, "network");
    }
    if (!res.ok) throw new ApiError(res.status);
    return (await res.json()) as T;
  };
  const post = <T>(path: string, body: unknown) =>
    call<T>(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return {
    async known(opts) {
      const init: RequestInit | undefined = opts?.fresh ? { cache: "reload" } : undefined;
      const first = await call<KnownResponse>("known", init);
      if (first.parts <= 1) return first;
      const all: KnownResponse = { ...first, artists: [], videos: [], channels: [], tracks: [] };
      for (let p = 0; p < first.parts; p++) {
        const part = await call<KnownResponse>(`known?part=${p}`, init);
        all.artists.push(...part.artists);
        all.videos.push(...part.videos);
        all.channels.push(...part.channels);
        all.tracks.push(...(part.tracks ?? []));
      }
      return all;
    },
    artists: (items) => post("artists", { items }),
    tracks: (items) => post("tracks", { items }),
    videos: (ids) => post("videos", { ids }),
  };
}
