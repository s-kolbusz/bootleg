/**
 * Enrichment progress and results in the device store (spec W10). Progress
 * is a set of settled keys plus every length received, written in one put
 * after each batch, so a closed tab loses at most the batch in flight.
 * Keyed by the extraction's createdAt: a new export starts fresh and the
 * old progress and result are deleted.
 */
import type { KvStore } from "../extract/store";
import type { ArtistInfo, TrackInfo } from "./api";

export type Durations = Record<string, { sec: number; source: "youtube" | "deezer" }>;

export interface Progress {
  createdAt: string;
  taxonomyVersion: string | null;
  /** Settled artists by key (any status). */
  artists: Record<string, ArtistInfo>;
  /** Settled tracks by trackKey. */
  tracks: Record<string, TrackInfo>;
  /** Video ids the server has answered (with or without a length). */
  doneVideos: string[];
  durations: Durations;
  /** Decoys pinned to each real item ("a:key", "t:trackKey", "v:id"), sent with it on every ask. */
  decoys?: Record<string, string[]>;
}

export interface SavedEnrichment {
  taxonomyVersion: string;
  /** Every queue settled; false after a limit, an error or an interruption. */
  complete: boolean;
  artists: Record<string, ArtistInfo>;
  tracks: Record<string, TrackInfo>;
}

const CURRENT = "enrich-current";
export const progressKey = (createdAt: string) => `enrich-progress:${createdAt}`;
export const enrichmentKey = (createdAt: string) => `enrichment:${createdAt}`;

export async function loadProgress(store: KvStore, createdAt: string): Promise<Progress> {
  const current = (await store.get(CURRENT)) as string | undefined;
  if (current !== undefined && current !== createdAt) {
    await store.delete(progressKey(current));
    await store.delete(enrichmentKey(current));
  }
  if (current !== createdAt) await store.put(CURRENT, createdAt);
  const saved = (await store.get(progressKey(createdAt))) as Progress | undefined;
  return saved ?? { createdAt, taxonomyVersion: null, artists: {}, tracks: {}, doneVideos: [], durations: {}, decoys: {} };
}

/** "Delete my data": the progress and the saved answers of the current export. */
export async function clearEnrichment(store: KvStore): Promise<void> {
  const current = (await store.get(CURRENT)) as string | undefined;
  if (current !== undefined) {
    await store.delete(progressKey(current));
    await store.delete(enrichmentKey(current));
  }
  await store.delete(CURRENT);
}

export const saveProgress = (store: KvStore, p: Progress) => store.put(progressKey(p.createdAt), p);

export const saveEnrichment = (store: KvStore, createdAt: string, e: SavedEnrichment) => store.put(enrichmentKey(createdAt), e);

export const loadEnrichment = async (store: KvStore, createdAt: string) =>
  ((await store.get(enrichmentKey(createdAt))) as SavedEnrichment | undefined) ?? null;
