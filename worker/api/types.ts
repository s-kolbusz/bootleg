/**
 * Wire types of /api/enrich/* (spec W4). The browser client imports these,
 * so the shapes live in one place.
 */
export interface Limit {
  kind: "youtube" | "cloudflare";
  /** UTC ISO time the limit resets: 00:00 UTC (Cloudflare) or Pacific midnight (YouTube). */
  resetsAt: string;
}

export interface ArtistInfo {
  key: string;
  name: string;
  image: string | null;
  fans: number | null;
  microgenres: { id: string; pl: string; en: string; weight: number }[];
  scene: string | null;
  city: string | null;
  approximate: boolean;
  status: "ok" | "not-found" | "ambiguous";
}

export interface ArtistItem { key: string; name: string; channelIds: string[]; sampleTitles: string[] }
export interface ArtistsResponse {
  taxonomyVersion: string;
  done: ArtistInfo[];
  pending: string[];
  retryAfterSec?: number;
  limit: Limit | null;
}

export interface TrackItem { artistKey: string; artistName: string; title: string }
export interface TrackInfo {
  artistKey: string;
  title: string;
  album: string | null;
  cover: string | null;
  durationSec: number | null;
  /** Release year from Deezer, for the listening age. */
  year: number | null;
  guests: string[];
  status: "ok" | "not-found" | "ambiguous";
}
export interface TracksResponse { done: TrackInfo[]; pending: string[]; retryAfterSec?: number; limit: Limit | null }

export interface VideosResponse {
  durations: Record<string, { sec: number; source: "youtube" }>;
  pending: string[];
  retryAfterSec?: number;
  limit: Limit | null;
}

export interface KnownResponse {
  taxonomyVersion: string;
  /** > 1: this answer is empty, fetch ?part=0..parts-1 (part = first hex digit of SHA-1 of the key). */
  parts: number;
  artists: string[];
  videos: string[];
  channels: string[];
  /** artistKey|titleKey, for decoy tracks (plan task 7). */
  tracks: string[];
}
