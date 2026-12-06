/**
 * Saved items and library (spec S10): playlist entries without Watch later,
 * one per video, bulk imports marked; titles of saved-but-never-played videos
 * from YouTube oEmbed, straight from the browser.
 */
import type { CsvFile } from "../takeout/ingest";

export interface SavedItem {
  videoId: string;
  addedAt: number;
  playlists: number;
  bulk: boolean;
  played: boolean;
  title?: string;
  channel?: string;
  /** Artist index, -1 = unknown. Added to S12 by the plan. */
  artist: number;
}

const BULK_MIN_ITEMS = 10;
const BULK_MAX_STEP_MS = 5000;

/** Indices of rows (sorted by time) that belong to a bulk import run. */
function bulkFlags(times: number[]): boolean[] {
  const flags = times.map(() => false);
  let start = 0;
  for (let i = 1; i <= times.length; i++) {
    if (i < times.length && times[i] - times[i - 1] <= BULK_MAX_STEP_MS) continue;
    if (i - start >= BULK_MIN_ITEMS) for (let j = start; j < i; j++) flags[j] = true;
    start = i;
  }
  return flags;
}

export function buildSaved(playlists: CsvFile[], playedVideoIds: Set<string>): SavedItem[] {
  const byId = new Map<string, SavedItem>();
  // the same playlist can come from two exports: count playlist names, not files
  const names = new Map<string, Set<string>>();
  for (const pl of playlists) {
    const rows = pl.rows
      .slice(1)
      .map((r) => ({ id: r[0]?.trim() ?? "", t: Date.parse(r[1]?.trim() ?? "") }))
      .filter((r) => r.id && !Number.isNaN(r.t))
      .sort((a, b) => a.t - b.t);
    const bulk = bulkFlags(rows.map((r) => r.t));
    rows.forEach((r, i) => {
      const prev = byId.get(r.id);
      if (!prev) {
        byId.set(r.id, { videoId: r.id, addedAt: r.t, playlists: 1, bulk: bulk[i], played: playedVideoIds.has(r.id), artist: -1 });
        names.set(r.id, new Set([pl.name]));
      } else {
        const seen = names.get(r.id)!;
        seen.add(pl.name);
        prev.playlists = seen.size;
        if (r.t < prev.addedAt) {
          prev.addedAt = r.t;
          prev.bulk = bulk[i];
        }
      }
    });
  }
  return [...byId.values()];
}

export interface LibraryRow {
  title: string;
  album: string;
  artists: string[];
}

/** music library songs.csv by video ID. The ID column header is localized, so it is taken as column 0. */
export function libraryIndex(library: CsvFile | null): Map<string, LibraryRow> {
  const out = new Map<string, LibraryRow>();
  if (!library || library.rows.length < 2) return out;
  const h = library.rows[0];
  const ti = h.indexOf("Song Title");
  const ai = h.indexOf("Album Title");
  const artistCols = h.map((c, i) => (/^Artist Name \d+$/.test(c) ? i : -1)).filter((i) => i >= 0);
  for (const r of library.rows.slice(1)) {
    const id = r[0]?.trim();
    if (!id) continue;
    out.set(id, {
      title: ti >= 0 ? r[ti] ?? "" : "",
      album: ai >= 0 ? r[ai] ?? "" : "",
      artists: artistCols.map((i) => (r[i] ?? "").trim()).filter(Boolean),
    });
  }
  return out;
}

export type OEmbedFetch = (videoId: string) => Promise<{ title: string; author_name: string } | null>;

export interface OEmbedOptions {
  concurrency: number;
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
  /** Video IDs already handled (resume). */
  skip?: Set<string>;
}

/** Fill title and channel of saved items that were never played. Failed or empty answers leave the item untouched. */
export async function fillFromOEmbed(items: SavedItem[], fetcher: OEmbedFetch, opts: OEmbedOptions): Promise<void> {
  const todo = items.filter((x) => !x.played && !x.title && !opts.skip?.has(x.videoId));
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < todo.length && !opts.signal?.aborted) {
      const item = todo[next++];
      try {
        const res = await fetcher(item.videoId);
        if (res?.title) {
          item.title = res.title;
          item.channel = res.author_name;
        }
      } catch {
        /* offline or blocked: leave as is */
      }
      done += 1;
      opts.onProgress?.(done, todo.length);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, opts.concurrency) }, worker));
}

export function browserOEmbed(): OEmbedFetch {
  return async (videoId) => {
    const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const j = (await res.json()) as { title?: string; author_name?: string };
    return j.title ? { title: j.title, author_name: j.author_name ?? "" } : null;
  };
}
