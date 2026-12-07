/**
 * The memory snapshot: static files of the site (plan 2026-12-07 "pamięć
 * statyczna"). `memory/current.json` names the version; every kind is split
 * into 16 parts by the first hex digit of SHA-1 of the key. The browser
 * fetches all of them, so the set of files fetched says nothing about a history.
 * Dates are rounded down to the week (W7: no exact fetch times in public files).
 */
import type { ArtistInfo, TrackInfo } from "../../../worker/api/types";

export const PARTS = 16;
export const KINDS = ["a", "t", "v"] as const;
export type Kind = (typeof KINDS)[number];

export interface Manifest {
  id: string;
  taxonomyVersion: string;
  builtAt: number;
  /** Raised by every compaction; a deploy from an older copy of the memory is refused (absent before 2026-12-07 fixes). */
  generation?: number;
  counts: { artists: number; tracks: number; videos: number };
}

/** An artist with its genre view for the manifest's taxonomy version. */
export type SnapArtist = Omit<ArtistInfo, "key"> & { checkedAt: number };
/** Keyed by memoryKey: artistKey|titleKey. */
export type SnapTrack = Omit<TrackInfo, "artistKey" | "title"> & { checkedAt: number };
/** sec = 0: YouTube did not return the video (known, without a length). */
export type SnapVideo = [sec: number, fetchedAt: number];

export async function partOf(key: string): Promise<number> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(key)));
  return h[0] >> 4;
}

export const partPath = (kind: Kind, n: number) => `memory/parts/${kind}-${n}.json`;
export const MANIFEST_PATH = "memory/current.json";

const DAY = 86_400_000;
/** Monday 00:00 UTC of the week of `ms` (1970-01-01 was a Thursday). */
export function weekFloor(ms: number): number {
  const days = Math.floor(ms / DAY);
  return (days - ((days + 3) % 7)) * DAY;
}
