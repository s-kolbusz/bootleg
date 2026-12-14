/**
 * The enrichment client (spec W10, plan task 7). Asks the Worker about the
 * queued artists, the top tracks and the videos whose real length matters,
 * every batch shuffled among decoys. Progress is saved after each batch;
 * lengths are merged with those already known and fed to retime() every 5
 * video batches and at the end. One run at a time across tabs (Web Locks).
 */
import { knownDurationsOf, retime as realRetime } from "../extract/extract";
import type { KvStore } from "../extract/store";
import type { KnownDurations } from "../extract/timing";
import type { ExtractResult } from "../extract/types";
import { ApiError, type ArtistInfo, type ArtistItem, type EnrichApi, type KnownResponse, type Limit, type TrackInfo, type TrackItem } from "./api";
import { decoyBatches, mixWithDecoys, pinDecoys, shuffle, trackKey, trackWork, videoThumbnail, videoWork } from "./batches";
import { loadSnapshot, type Snapshot } from "./snapshot";
import { loadProgress, saveEnrichment, saveProgress, type Progress } from "./store";
import { cleanTitle, normKey } from "../../../worker/enrich/match";

export interface EnrichState {
  phase: "artists" | "tracks" | "videos" | "waiting-limit" | "waiting-queue" | "error" | "done";
  done: number;
  total: number;
  resetsAt?: string;
  etaSec?: number;
}

export interface Enrichment {
  taxonomyVersion: string;
  artists: Record<string, ArtistInfo>;
  tracks: Record<string, TrackInfo>;
  /** Already retimed with every known length. */
  result: ExtractResult;
}

export interface Locks {
  request<T>(name: string, cb: () => Promise<T>): Promise<T>;
}

export interface EnricherDeps {
  api: EnrichApi;
  store: KvStore;
  rnd: () => number;
  now: () => number;
  sleep?: (ms: number) => Promise<void>;
  retime?: (result: ExtractResult, durations: KnownDurations) => ExtractResult;
  /** Real items per batch; decoys come on top. */
  batch?: Partial<{ artists: number; tracks: number; videos: number }>;
  /** undefined = navigator.locks when present; null = no lock. */
  locks?: Locks | null;
  /** The memory snapshot (static files of the site); default: loadSnapshot(fetch) from this origin. */
  snapshot?: () => Promise<Snapshot>;
}

const RETRY_MS = [2000, 4000, 8000];
const RETIME_EVERY = 5;
/** The server's retryAfterSec is an estimate for the whole queue; look again at least once a minute. */
const MAX_WAIT_SEC = 60;
const LOCK = "bootleg-enrich";
/** YouTube lengths at most 30 days old (E12); an older snapshot entry counts as missing. */
const VIDEO_MAX_AGE_MS = 30 * 86_400_000;
/** The Worker asks the sources again about a not-found older than this (STALE); until then the snapshot's answer stands. */
const NOT_FOUND_MAX_AGE_MS = 30 * 86_400_000;

class Stop {
  constructor(readonly state: EnrichState) {}
}

function defaultLocks(): Locks | null {
  const l = typeof navigator !== "undefined" ? (navigator as { locks?: Locks }).locks : undefined;
  return l ? { request: (name, cb) => l.request(name, cb) } : null;
}

export function createEnricher(deps: EnricherDeps) {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const retime = deps.retime ?? realRetime;
  const size = { artists: 25, tracks: 25, videos: 250, ...deps.batch };
  const locks = deps.locks === undefined ? defaultLocks() : deps.locks;
  const snapshot = deps.snapshot ?? (() => loadSnapshot((...a) => fetch(...a)));

  async function call<T>(fn: (attempt: number) => Promise<T>): Promise<T> {
    for (let i = 0; ; i++) {
      try {
        return await fn(i);
      } catch (e) {
        if (e instanceof ApiError && e.retryable && i < RETRY_MS.length) {
          await sleep(RETRY_MS[i]);
          continue;
        }
        throw e;
      }
    }
  }

  async function run(result: ExtractResult, onState: (s: EnrichState) => void, signal?: AbortSignal): Promise<Enrichment> {
    const p = await loadProgress(deps.store, result.createdAt);
    const save = () => saveProgress(deps.store, p);
    const aborted = () => signal?.aborted === true;

    const merged = () => mergeDurations(result, p);
    let current = result;
    const finish = async (complete = false): Promise<Enrichment> => {
      current = retime(result, merged());
      const e = { taxonomyVersion: p.taxonomyVersion ?? "", artists: p.artists, tracks: withCovers(result, p.tracks) };
      await saveEnrichment(deps.store, result.createdAt, { ...e, complete });
      return { ...e, result: current };
    };

    const stopOn = (limit: Limit | null | undefined, kinds: Limit["kind"][]) => {
      if (limit && kinds.includes(limit.kind)) throw new Stop({ phase: "waiting-limit", done: 0, total: 0, resetsAt: limit.resetsAt });
    };
    /** Repeat passes over what is still pending, waiting retryAfterSec between them. */
    async function untilSettled(phase: EnrichState["phase"], total: number, pass: () => Promise<{ left: number; retryAfterSec?: number }>) {
      for (;;) {
        const { left, retryAfterSec } = await pass();
        if (left === 0 || aborted()) return;
        const eta = retryAfterSec ?? 30;
        onState({ phase: "waiting-queue", done: total - left, total, etaSec: eta });
        await sleep(Math.min(eta, MAX_WAIT_SEC) * 1000);
        if (aborted()) return;
        onState({ phase, done: total - left, total });
      }
    }

    try {
      // the snapshot first: a broken part stops the run before anything is sent (plan 2026-12-07)
      // The snapshot and /known must be of one taxonomy version. They differ while a deploy spreads or when
      // the browser holds an hour-old /known: both are read again (/known past the HTTP cache), and a lasting
      // difference ends in the error state. Going on would send the whole history to the Worker as unknown.
      const [snap, known] = await call(async (attempt): Promise<[Snapshot, KnownResponse]> => {
        const s = await snapshot();
        const k = await deps.api.known(attempt > 0 ? { fresh: true } : undefined);
        if (s.manifest && s.manifest.taxonomyVersion !== k.taxonomyVersion) throw new ApiError(503, "snapshot version");
        return [s, k];
      });
      if (p.taxonomyVersion !== null && known.taxonomyVersion !== p.taxonomyVersion) {
        p.artists = {};
        p.taxonomyVersion = null;
      }
      const pinned = (p.decoys ??= {});
      /** Some real items had no decoy to go with (empty pool): they stay unenriched and the run is not complete. */
      let unsent = false;

      const candidates = result.enrichQueue;
      const tracks = trackWork(result);
      // known tracks go as artistKey + titleKey, exactly like decoys; the answer is mapped back to the real title
      const memoryKey = (t: TrackItem) => `${t.artistKey}|${normKey(cleanTitle(t.title))}`;
      const videosOf = recordingVideos(result);
      const work = videoWork(result).flatMap((w) => shuffle(w.ids, deps.rnd));
      const done = new Set(p.doneVideos);
      const deezerLength = (k: string, sec: number | null) => {
        if (!sec) return;
        for (const v of videosOf.get(k) ?? []) if (p.durations[v]?.source !== "youtube") p.durations[v] = { sec, source: "deezer" };
      };

      // ---- what the snapshot knows never reaches the Worker. A not-found counts as an answer for 30 days,
      // unless D1 or its queue has the key (/known): then D1 may know better and it goes as a bare key
      const settles = (status: string, checkedAt: number, inKnown: boolean) =>
        status !== "not-found" || (!inKnown && checkedAt >= deps.now() - NOT_FOUND_MAX_AGE_MS);
      const knownArtistKeys = new Set(known.artists);
      const knownTrackKeys = new Set(known.tracks);
      if (snap.manifest) {
        let filled = 0;
        for (const c of candidates) {
          const a = p.artists[c.key] ? undefined : snap.artist(c.key);
          if (!a || !settles(a.status, a.checkedAt, knownArtistKeys.has(c.key))) continue;
          p.artists[c.key] = { key: c.key, name: a.name, image: a.image, fans: a.fans, microgenres: a.microgenres, scene: a.scene, city: a.city, approximate: a.approximate, status: a.status };
          filled++;
        }
        // the version the views belong to: without it the first Worker answer would drop them
        if (filled > 0) p.taxonomyVersion = snap.manifest.taxonomyVersion;
        await save();
        for (const t of tracks) {
          const k = trackKey(t);
          const hit = p.tracks[k] ? undefined : snap.track(memoryKey(t));
          if (!hit || !settles(hit.status, hit.checkedAt, knownTrackKeys.has(memoryKey(t)))) continue;
          p.tracks[k] = { artistKey: t.artistKey, title: t.title, album: hit.album, cover: hit.cover, durationSec: hit.durationSec, year: hit.year, guests: hit.guests, status: hit.status };
          deezerLength(k, hit.durationSec);
        }
        await save();
        const freshFrom = deps.now() - VIDEO_MAX_AGE_MS;
        for (const id of work) {
          const v = done.has(id) ? undefined : snap.video(id);
          if (!v || v[1] < freshFrom) continue;
          if (v[0] > 0) p.durations[id] = { sec: v[0], source: "youtube" };
          done.add(id);
        }
        p.doneVideos = [...done];
        await save();
      }

      // ---- artists
      const realArtists = new Set(candidates.map((c) => c.key));
      const bare = (key: string): ArtistItem => ({ key, name: key, channelIds: [], sampleTitles: [] });
      const artistPool = known.artists.filter((k) => !realArtists.has(k));
      // what the memory already has goes as a bare key, exactly like a decoy; names and titles only for new artists
      const knownArtists = new Set(known.artists);
      const aId = (c: { key: string }) => `a:${c.key}`;
      const artistLeft = () => candidates.filter((c) => !p.artists[c.key] && (pinned[aId(c)]?.length ?? 0) > 0).length;
      await untilSettled("artists", candidates.length, async () => {
        let retryAfterSec: number | undefined;
        for (let restart = true; restart; ) {
          restart = false;
          const todo = candidates.filter((c) => !p.artists[c.key]);
          pinDecoys(todo.map(aId), artistPool, pinned, deps.rnd);
          await save();
          const batches = decoyBatches(todo, aId, pinned, size.artists);
          if (batches.reduce((n, b) => n + b.real.length, 0) < todo.length) unsent = true;
          for (const batch of batches) {
            if (aborted()) return { left: 0 };
            const items = batch.real.map(({ key, name, channelIds, sampleTitles }) => (knownArtists.has(key) ? bare(key) : { key, name, channelIds, sampleTitles }));
            const res = await call(async () => {
              const res = await deps.api.artists(mixWithDecoys(items, batch.decoys.map(bare), deps.rnd));
              // a Worker of another version than the snapshot (a deploy still spreading): ask again, then stop.
              // Dropping the snapshot's artists here would send them all to the Worker as unknown.
              if (snap.manifest && res.taxonomyVersion !== snap.manifest.taxonomyVersion) throw new ApiError(503, "taxonomy version");
              return res;
            });
            if (p.taxonomyVersion !== res.taxonomyVersion) {
              const hadAnswers = p.taxonomyVersion !== null;
              p.artists = {};
              p.taxonomyVersion = res.taxonomyVersion;
              restart = hadAnswers;
            }
            for (const d of res.done) if (realArtists.has(d.key)) p.artists[d.key] = d;
            await save();
            stopOn(res.limit, ["cloudflare"]);
            if (res.pending.some((k) => realArtists.has(k))) retryAfterSec = Math.max(retryAfterSec ?? 0, res.retryAfterSec ?? 0);
            onState({ phase: "artists", done: Object.keys(p.artists).length, total: candidates.length });
            if (restart) break;
          }
        }
        return { left: artistLeft(), retryAfterSec };
      });
      if (aborted()) return await finish();

      // ---- tracks
      const realTracks = new Set(tracks.map(trackKey));
      const knownTracks = new Set(known.tracks);
      const realKnown = new Set(tracks.map(memoryKey));
      const bareTrack = (k: string): TrackItem => {
        const [artistKey, title] = k.split("|");
        return { artistKey, artistName: artistKey, title: title ?? "" };
      };
      const trackPool = known.tracks.filter((k) => !realKnown.has(k) && bareTrack(k).title && !realTracks.has(trackKey(bareTrack(k))));
      const tId = (t: TrackItem) => `t:${trackKey(t)}`;
      const trackOpen = () => tracks.filter((t) => !p.tracks[trackKey(t)]);
      await untilSettled("tracks", tracks.length, async () => {
        let retryAfterSec: number | undefined;
        const todo = trackOpen();
        pinDecoys(todo.map(tId), trackPool, pinned, deps.rnd);
        await save();
        const batches = decoyBatches(todo, tId, pinned, size.tracks);
        if (batches.reduce((n, b) => n + b.real.length, 0) < todo.length) unsent = true;
        for (const batch of batches) {
          if (aborted()) return { left: 0 };
          const back = new Map<string, TrackItem>();
          const sent = batch.real.map((t) => {
            const m = memoryKey(t);
            const item = knownTracks.has(m) ? bareTrack(m) : t;
            back.set(trackKey(item), t);
            return item;
          });
          const res = await call(() => deps.api.tracks(mixWithDecoys(sent, batch.decoys.map(bareTrack), deps.rnd)));
          for (const answer of res.done) {
            const real = back.get(trackKey(answer));
            if (!real) continue;
            const k = trackKey(real);
            p.tracks[k] = { ...answer, title: real.title };
            deezerLength(k, answer.durationSec);
          }
          await save();
          stopOn(res.limit, ["cloudflare"]);
          if (res.pending.length > 0) retryAfterSec = Math.max(retryAfterSec ?? 0, res.retryAfterSec ?? 0);
          onState({ phase: "tracks", done: Object.keys(p.tracks).length, total: tracks.length });
        }
        return { left: trackOpen().filter((t) => (pinned[tId(t)]?.length ?? 0) > 0).length, retryAfterSec };
      });
      if (aborted()) return await finish();

      // ---- videos
      const realVideos = new Set(work);
      const videoPool = known.videos.filter((v) => !realVideos.has(v));
      const knownYt = knownDurationsOf(result);
      const vId = (id: string) => `v:${id}`;
      const open = () => work.filter((v) => !done.has(v) && p.durations[v]?.source !== "youtube" && knownYt.get(v)?.source !== "youtube");
      const sendable = () => open().filter((v) => (pinned[vId(v)]?.length ?? 0) > 0);
      let batches = 0;
      await untilSettled("videos", work.length, async () => {
        let retryAfterSec: number | undefined;
        // past the YouTube limit the memory still answers lengths it has: ask every batch, then stop
        let ytLimit: Limit | null = null;
        const todo = open();
        pinDecoys(todo.map(vId), videoPool, pinned, deps.rnd);
        await save();
        const groups = decoyBatches(todo, vId, pinned, size.videos);
        if (groups.reduce((n, b) => n + b.real.length, 0) < todo.length) unsent = true;
        for (const { real: batch, decoys } of groups) {
          if (aborted()) return { left: 0 };
          const res = await call(() => deps.api.videos(mixWithDecoys(batch, decoys, deps.rnd)));
          for (const [id, d] of Object.entries(res.durations)) if (realVideos.has(id)) p.durations[id] = d;
          const pending = new Set(res.pending);
          for (const id of batch) if (!pending.has(id)) done.add(id);
          p.doneVideos = [...done];
          await save();
          batches++;
          if (batches % RETIME_EVERY === 0) current = retime(result, merged());
          stopOn(res.limit, ["cloudflare"]);
          if (res.limit?.kind === "youtube") ytLimit = res.limit;
          if (batch.some((id) => pending.has(id))) retryAfterSec = Math.max(retryAfterSec ?? 0, res.retryAfterSec ?? 0);
          onState({ phase: "videos", done: work.length - open().length, total: work.length });
        }
        if (sendable().length > 0) stopOn(ytLimit, ["youtube"]);
        return { left: sendable().length, retryAfterSec };
      });

      const out = await finish(!aborted() && !unsent);
      if (!aborted()) onState({ phase: "done", done: work.length, total: work.length });
      return out;
    } catch (e) {
      await save();
      if (e instanceof Stop) {
        const out = await finish();
        onState(e.state);
        return out;
      }
      if (e instanceof ApiError) {
        if (!e.retryable) console.error("enrich: request rejected", e.status);
        const out = await finish();
        onState({ phase: "error", done: 0, total: 0 });
        return out;
      }
      throw e;
    }
  }

  return {
    run(result: ExtractResult, onState: (s: EnrichState) => void, signal?: AbortSignal): Promise<Enrichment> {
      const go = () => run(result, onState, signal);
      return locks ? locks.request(LOCK, go) : go();
    },
  };
}

/** Lengths already in the result plus those received; YouTube wins over Deezer. */
function mergeDurations(result: ExtractResult, p: Progress): KnownDurations {
  const m: KnownDurations = knownDurationsOf(result);
  for (const [id, d] of Object.entries(p.durations)) if (d.source === "youtube" || m.get(id)?.source !== "youtube") m.set(id, d);
  return m;
}

/** What the saved progress gives right now, for "show now" while the run goes on. */
export async function enrichmentSoFar(
  store: KvStore,
  result: ExtractResult,
  retime: (r: ExtractResult, d: KnownDurations) => ExtractResult = realRetime
): Promise<Enrichment> {
  const p = await loadProgress(store, result.createdAt);
  return { taxonomyVersion: p.taxonomyVersion ?? "", artists: p.artists, tracks: withCovers(result, p.tracks), result: retime(result, mergeDurations(result, p)) };
}

/** trackKey → every video id of the recordings with that artist and title. */
function recordingVideos(result: ExtractResult): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const r of result.recordings) {
    const a = result.artists[r.artist];
    if (!a) continue;
    const k = trackKey({ artistKey: a.key, title: r.title });
    m.set(k, [...(m.get(k) ?? []), ...r.videoIds]);
  }
  return m;
}

/** No Deezer cover: the thumbnail of the recording's most played video (D5). */
function withCovers(result: ExtractResult, tracks: Record<string, TrackInfo>): Record<string, TrackInfo> {
  const plays = new Map<string, number>();
  for (const v of result.events.videoId) plays.set(v, (plays.get(v) ?? 0) + 1);
  const videos = recordingVideos(result);
  const out: Record<string, TrackInfo> = {};
  for (const [k, t] of Object.entries(tracks)) {
    if (t.cover) {
      out[k] = t;
      continue;
    }
    const best = [...(videos.get(k) ?? [])].sort((a, b) => (plays.get(b) ?? 0) - (plays.get(a) ?? 0))[0];
    out[k] = best ? { ...t, cover: videoThumbnail(best) } : t;
  }
  return out;
}
