/**
 * Reads the memory snapshot (static files of the site) in the browser. All
 * 48 parts are fetched whatever the history holds, so the set of requests
 * says nothing about it; they are immutable for a given id and come from the
 * browser cache on later visits. No manifest = no snapshot: the client works
 * as before. A broken part with a manifest present is a retryable error, so
 * the client never falls back to sending the whole history to the Worker.
 */
import { ApiError } from "./api";
import { KINDS, MANIFEST_PATH, PARTS, partPath, type Manifest, type SnapArtist, type SnapTrack, type SnapVideo } from "./snapshotFormat";

export interface Snapshot {
  manifest: Manifest | null;
  artist(key: string): SnapArtist | undefined;
  track(memoryKey: string): SnapTrack | undefined;
  video(id: string): SnapVideo | undefined;
}

const PARALLEL = 6;

export function emptySnapshot(): Snapshot {
  return { manifest: null, artist: () => undefined, track: () => undefined, video: () => undefined };
}

/** The parsed body when the answer is ok JSON holding an object, else null. */
async function jsonObject(res: Response): Promise<Record<string, unknown> | null> {
  if (!res.ok || !(res.headers.get("content-type") ?? "").includes("json")) return null;
  try {
    const body: unknown = await res.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function loadSnapshot(f: typeof fetch, base = "", onProgress?: (done: number, total: number) => void): Promise<Snapshot> {
  let res: Response;
  try {
    res = await f(`${base}/${MANIFEST_PATH}`, { cache: "no-cache" });
  } catch {
    // no network: the Worker is not reachable either; retry rather than act as if there were no snapshot
    throw new ApiError(0, "snapshot");
  }
  const m = await jsonObject(res);
  if (!m || typeof m.id !== "string" || typeof m.taxonomyVersion !== "string") return emptySnapshot();
  const manifest = m as unknown as Manifest;

  const maps = { a: new Map<string, unknown>(), t: new Map<string, unknown>(), v: new Map<string, unknown>() };
  const jobs = KINDS.flatMap((k) => Array.from({ length: PARTS }, (_, n) => [k, n] as const));
  const total = jobs.length;
  let done = 0;
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const [k, n] = jobs[next++];
      let part: Record<string, unknown> | null;
      try {
        part = await jsonObject(await f(`${base}/${partPath(k, n)}?v=${encodeURIComponent(manifest.id)}`));
      } catch {
        part = null;
      }
      if (!part) throw new ApiError(503, "snapshot");
      for (const [key, v] of Object.entries(part)) maps[k].set(key, v);
      onProgress?.(++done, total);
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return {
    manifest,
    artist: (key) => maps.a.get(key) as SnapArtist | undefined,
    track: (key) => maps.t.get(key) as SnapTrack | undefined,
    video: (id) => maps.v.get(id) as SnapVideo | undefined,
  };
}
