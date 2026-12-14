import { describe, expect, it } from "vitest";
import { retime as realRetime } from "../extract/extract";
import { createMemoryStore } from "../extract/store";
import type { KnownDurations } from "../extract/timing";
import type { ExtractResult } from "../extract/types";
import { ApiError, type ArtistItem, type EnrichApi, type KnownResponse, type TrackItem } from "./api";
import { trackKey, videoWork } from "./batches";
import { cleanTitle, normKey } from "../../../worker/enrich/match";
import { createEnricher, enrichmentSoFar, type EnrichState, type Locks } from "./client";
import { emptySnapshot, loadSnapshot, type Snapshot } from "./snapshot";
import type { SnapArtist, SnapTrack, SnapVideo } from "./snapshotFormat";
import type { Progress } from "./store";
import { makeResult } from "./__fixtures__/result";

/** Deterministic random source (mulberry32). */
function seeded(seed = 7) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KNOWN: KnownResponse = {
  taxonomyVersion: "v1",
  parts: 1,
  artists: Array.from({ length: 200 }, (_, i) => `decoy artist ${i}`),
  videos: Array.from({ length: 400 }, (_, i) => `d${String(i).padStart(10, "0")}`),
  channels: [],
  tracks: Array.from({ length: 200 }, (_, i) => `decoy artist ${i}|song ${i}`),
};

interface Call { kind: "artists" | "tracks" | "videos"; items: unknown[] }

interface FakeOpts {
  version?: (artistCall: number) => string;
  videoLimitAt?: number;
  fail?: (kind: Call["kind"], n: number) => number | null;
  afterCall?: (kind: Call["kind"], n: number) => void;
  noYoutube?: Set<string>;
  trackSec?: number;
  known?: KnownResponse;
  /** The taxonomy version /known answers on its n-th call (1-based). */
  knownVersion?: (knownCall: number) => string;
  /** Only this video batch hits the YouTube limit (the server still answers lengths it knows). */
  videoLimitOnly?: number;
}

function fakeApi(o: FakeOpts = {}) {
  const calls: Call[] = [];
  const count = { artists: 0, tracks: 0, videos: 0 };
  let inFlight = 0;
  let maxInFlight = 0;
  const enter = async <T>(kind: Call["kind"], items: unknown[], answer: () => T): Promise<T> => {
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await Promise.resolve();
    inFlight--;
    const n = ++count[kind];
    const status = o.fail?.(kind, n);
    if (status) throw new ApiError(status);
    calls.push({ kind, items });
    const res = answer();
    o.afterCall?.(kind, n);
    return res;
  };
  const knownCalls: boolean[] = [];
  const api: EnrichApi = {
    known: async (opts) => {
      knownCalls.push(opts?.fresh === true);
      return { ...(o.known ?? KNOWN), ...(o.knownVersion ? { taxonomyVersion: o.knownVersion(knownCalls.length) } : {}) };
    },
    artists: (items: ArtistItem[]) =>
      enter("artists", items, () => {
        const v = o.version?.(count.artists) ?? "v1";
        return {
          taxonomyVersion: v,
          done: items.map((i) => ({
            key: i.key, name: i.name, image: null, fans: 1, scene: null, city: null, approximate: false, status: "ok" as const,
            microgenres: [{ id: `genre-${v}`, pl: "g", en: "g", weight: 1 }],
          })),
          pending: [],
          limit: null,
        };
      }),
    tracks: (items: TrackItem[]) =>
      enter("tracks", items, () => ({
        done: items.map((i) => ({ artistKey: i.artistKey, title: i.title, album: "A", cover: null, durationSec: o.trackSec ?? 200, year: 2020, guests: [], status: "ok" as const })),
        pending: [],
        limit: null,
      })),
    videos: (ids: string[]) =>
      enter("videos", ids, () => {
        if ((o.videoLimitAt && count.videos >= o.videoLimitAt) || o.videoLimitOnly === count.videos) {
          return { durations: {}, pending: ids, limit: { kind: "youtube" as const, resetsAt: "2026-12-07T08:00:00.000Z" } };
        }
        const durations: Record<string, { sec: number; source: "youtube" }> = {};
        for (const id of ids) if (!o.noYoutube?.has(id)) durations[id] = { sec: 300, source: "youtube" };
        return { durations, pending: [], limit: null };
      }),
  };
  return { api, calls, count, knownCalls, maxInFlight: () => maxInFlight };
}

const BATCH = { artists: 4, tracks: 10, videos: 4 };

function setup(o: FakeOpts = {}, extra: { locks?: Locks; store?: ReturnType<typeof createMemoryStore>; snapshot?: () => Promise<Snapshot>; now?: number } = {}) {
  const fake = fakeApi(o);
  const store = extra.store ?? createMemoryStore();
  const retimes: KnownDurations[] = [];
  const slept: number[] = [];
  const states: EnrichState[] = [];
  const enricher = createEnricher({
    api: fake.api,
    store,
    rnd: seeded(),
    now: () => extra.now ?? 0,
    sleep: async (ms) => void slept.push(ms),
    retime: (r: ExtractResult, d: KnownDurations) => {
      retimes.push(new Map(d));
      return realRetime(r, d);
    },
    batch: BATCH,
    locks: extra.locks,
    snapshot: extra.snapshot ?? (async () => emptySnapshot()),
  });
  return { ...fake, store, retimes, slept, states, enricher, onState: (s: EnrichState) => void states.push(s) };
}

const realIds = (r: ExtractResult) => new Set(videoWork(r).flatMap((w) => w.ids));

describe("createEnricher", () => {
  it("hides every batch among at least 40% decoys, in a new order", async () => {
    const r = await makeResult();
    const t = setup();
    await t.enricher.run(r, t.onState);
    const real = new Set([...r.artists.map((a) => a.key), ...realIds(r)]);
    const isReal = (x: unknown) => {
      if (typeof x === "string") return real.has(x);
      if ("key" in (x as object)) return real.has((x as ArtistItem).key);
      return !(x as TrackItem).artistKey.startsWith("decoy");
    };
    expect(t.calls.length).toBeGreaterThan(5);
    for (const c of t.calls) {
      const n = c.items.filter(isReal).length;
      expect((c.items.length - n) / c.items.length).toBeGreaterThanOrEqual(0.4);
    }
    const firstVideos = t.calls.find((c) => c.kind === "videos")!.items.filter(isReal);
    const order = videoWork(r).flatMap((w) => w.ids).filter((id) => firstVideos.includes(id));
    expect(firstVideos).not.toEqual(order);
    expect(t.states.at(-1)?.phase).toBe("done");
  });

  it("resumes after an interruption without sending any real id twice and keeps earlier lengths", async () => {
    const r = await makeResult();
    const store = createMemoryStore();
    const ctl = new AbortController();
    const first = setup({ afterCall: (k, n) => k === "videos" && n === 7 && ctl.abort() }, { store });
    await first.enricher.run(r, first.onState, ctl.signal);
    expect(first.count.videos).toBe(7);

    const second = setup({}, { store });
    const done = await second.enricher.run(r, second.onState);
    const real = realIds(r);
    const sent = [...first.calls, ...second.calls].filter((c) => c.kind === "videos").flatMap((c) => c.items as string[]).filter((id) => real.has(id));
    expect(new Set(sent).size).toBe(sent.length);
    expect(sent.length).toBe(real.size);
    // every recording got its YouTube length, also those fetched in batches 6 and 7 before the stop
    expect(done.result.recordings.every((rec) => rec.durationSource === "youtube")).toBe(true);
  });

  it("calls retime at most once per 5 video batches plus once at the end", async () => {
    const r = await makeResult();
    const t = setup();
    await t.enricher.run(r, t.onState);
    expect(t.retimes.length).toBeLessThanOrEqual(Math.ceil(t.count.videos / 5) + 1);
  });

  it("on a YouTube limit waits for the reset and ends with a partial result", async () => {
    const r = await makeResult();
    const t = setup({ videoLimitAt: 2 });
    const done = await t.enricher.run(r, t.onState);
    const last = t.states.at(-1)!;
    expect(last.phase).toBe("waiting-limit");
    expect(last.resetsAt).toBe("2026-12-07T08:00:00.000Z");
    expect(done.result.recordings.some((rec) => rec.durationSource === "youtube")).toBe(true);
    expect(Object.keys(done.artists).length).toBe(r.artists.length);
  });

  it("after a YouTube limit still asks the remaining batches for lengths the memory already has", async () => {
    const r = await makeResult();
    const t = setup({ videoLimitOnly: 1 });
    await t.enricher.run(r, t.onState);
    const batches = Math.ceil(realIds(r).size / BATCH.videos);
    expect(t.count.videos).toBe(batches);
    expect(t.states.at(-1)!.phase).toBe("waiting-limit");
  });

  it("drops genre answers of an older taxonomy version", async () => {
    const r = await makeResult();
    const t = setup({ version: (n) => (n <= 1 ? "v1" : "v2") });
    const done = await t.enricher.run(r, t.onState);
    expect(done.taxonomyVersion).toBe("v2");
    expect(Object.values(done.artists).map((a) => a.microgenres[0].id)).toEqual(r.artists.map(() => "genre-v2"));
  });

  it("gives Deezer lengths to every video of a recording, never over YouTube", async () => {
    const r = await makeResult();
    const rec = r.recordings[0];
    const extra = ["extra000001", "extra000002"];
    rec.videoIds = [...rec.videoIds, ...extra];
    const noYt = new Set([...rec.videoIds]);
    const t = setup({ noYoutube: noYt });
    await t.enricher.run(r, t.onState);
    const last = t.retimes.at(-1)!;
    for (const v of rec.videoIds) expect(last.get(v)).toEqual({ sec: 200, source: "deezer" });
    const other = r.recordings[1].videoIds[0];
    expect(last.get(other)).toEqual({ sec: 300, source: "youtube" });
  });

  it("retries 429/5xx after 2 and 4 s and succeeds", async () => {
    const r = await makeResult();
    const t = setup({ fail: (k, n) => (k === "artists" && n <= 2 ? 503 : null) });
    await t.enricher.run(r, t.onState);
    expect(t.slept.slice(0, 2)).toEqual([2000, 4000]);
    expect(t.states.at(-1)?.phase).toBe("done");
  });

  it("ends in the error state after 3 retries", async () => {
    const r = await makeResult();
    const t = setup({ fail: (k) => (k === "artists" ? 503 : null) });
    await t.enricher.run(r, t.onState);
    expect(t.slept).toEqual([2000, 4000, 8000]);
    expect(t.states.at(-1)?.phase).toBe("error");
  });

  it("does not retry a 400", async () => {
    const r = await makeResult();
    const t = setup({ fail: (k) => (k === "artists" ? 400 : null) });
    await t.enricher.run(r, t.onState);
    expect(t.slept).toEqual([]);
    expect(t.states.at(-1)?.phase).toBe("error");
  });

  it("runs one enrichment at a time across tabs", async () => {
    const r = await makeResult();
    let chain = Promise.resolve();
    const locks: Locks = {
      request: (_name, cb) => {
        const next = chain.then(cb);
        chain = next.then(() => undefined, () => undefined);
        return next;
      },
    };
    const store = createMemoryStore();
    const a = setup({}, { locks, store });
    const b = setup({}, { locks, store });
    await Promise.all([a.enricher.run(r, a.onState), b.enricher.run(r, b.onState)]);
    const real = realIds(r);
    const sentByB = b.calls.filter((c) => c.kind === "videos").flatMap((c) => c.items as string[]).filter((id) => real.has(id));
    expect(sentByB).toEqual([]);
  });

  it("starts fresh progress for a new export and deletes the old one", async () => {
    const r = await makeResult();
    const store = createMemoryStore();
    const t = setup({}, { store });
    await t.enricher.run(r, t.onState);
    expect(await store.get(`enrich-progress:${r.createdAt}`)).toBeTruthy();
    const newer = { ...r, createdAt: "2026-12-31T00:00:00.000Z" };
    await setup({}, { store }).enricher.run(newer, () => {});
    expect(await store.get(`enrich-progress:${r.createdAt}`)).toBeUndefined();
    expect(await store.get(`enrichment:${r.createdAt}`)).toBeUndefined();
    expect(await store.get(`enrichment:${newer.createdAt}`)).toMatchObject({ complete: true });
  });

  it("marks a run stopped by a limit as not complete", async () => {
    const r = await makeResult();
    const t = setup({ videoLimitAt: 1 });
    await t.enricher.run(r, t.onState);
    expect(await t.store.get(`enrichment:${r.createdAt}`)).toMatchObject({ complete: false });
  });
});

describe("createEnricher: server queue", () => {
  it("waits retryAfterSec for artists still in the server queue, then asks only for them", async () => {
    const r = await makeResult();
    const t = setup();
    const base = t.api.artists;
    let first = true;
    t.api.artists = async (items) => {
      const res = await base(items);
      if (!first) return res;
      first = false;
      const held = r.artists[0].key;
      return { ...res, done: res.done.filter((d) => d.key !== held), pending: [held], retryAfterSec: 12 };
    };
    const done = await t.enricher.run(r, t.onState);
    expect(t.states.some((s) => s.phase === "waiting-queue" && s.etaSec === 12)).toBe(true);
    expect(t.slept).toContain(12_000);
    expect(Object.keys(done.artists).length).toBe(r.artists.length);
    const askedAgain = t.calls.filter((c) => c.kind === "artists").at(-1)!.items.map((i) => (i as ArtistItem).key).filter((k) => !k.startsWith("decoy"));
    expect(askedAgain).toEqual([r.artists[0].key]);
  });

  it("never sleeps more than a minute at a time, whatever retryAfterSec says", async () => {
    const r = await makeResult();
    const t = setup();
    const base = t.api.artists;
    let first = true;
    t.api.artists = async (items) => {
      const res = await base(items);
      if (!first) return res;
      first = false;
      const held = r.artists[0].key;
      return { ...res, done: res.done.filter((d) => d.key !== held), pending: [held], retryAfterSec: 66_000 };
    };
    await t.enricher.run(r, t.onState);
    expect(t.states.some((s) => s.phase === "waiting-queue" && s.etaSec === 66_000)).toBe(true);
    expect(Math.max(...t.slept)).toBeLessThanOrEqual(60_000);
  });
});

describe("createEnricher: what the memory already knows", () => {
  it("sends known artists and tracks as bare keys, exactly like decoys, and keeps the real titles", async () => {
    const r = await makeResult();
    const a0 = r.artists[0];
    const rec = r.recordings.find((x) => x.artist === 0)!;
    const titleKey = normKey(cleanTitle(rec.title));
    const t = setup({ known: { ...KNOWN, artists: [...KNOWN.artists, a0.key], tracks: [...KNOWN.tracks, `${a0.key}|${titleKey}`] } });
    const done = await t.enricher.run(r, t.onState);

    const sentArtists = t.calls.filter((c) => c.kind === "artists").flatMap((c) => c.items as ArtistItem[]);
    expect(sentArtists.find((i) => i.key === a0.key)).toEqual({ key: a0.key, name: a0.key, channelIds: [], sampleTitles: [] });
    expect(sentArtists.find((i) => i.key === r.artists[1].key)!.name).toBe(r.artists[1].name);

    const sentTracks = t.calls.filter((c) => c.kind === "tracks").flatMap((c) => c.items as TrackItem[]);
    expect(sentTracks.some((i) => i.artistKey === a0.key && i.title === rec.title)).toBe(false);
    expect(sentTracks).toContainEqual({ artistKey: a0.key, artistName: a0.key, title: titleKey });
    expect(done.tracks[trackKey({ artistKey: a0.key, title: rec.title })]?.title).toBe(rec.title);
    expect(t.states.at(-1)?.phase).toBe("done");
  });
});

describe("videoWork", () => {
  it("puts the videos of the year's top tracks first (tier 0), once, even when they would be tier 3", async () => {
    const r = await makeResult();
    const rec = r.recordings[0];
    const a0 = r.artists[rec.artist];
    // without its artist in the queue, the video would only be a tier-3 video of the year
    r.enrichQueue = r.enrichQueue.filter((c) => c.key !== a0.key);
    const work = videoWork(r);
    expect(work[0].tier).toBe(0);
    expect(work[0].ids).toContain(rec.videoIds[0]);
    expect(work.flatMap((w) => w.ids).filter((id) => id === rec.videoIds[0]).length).toBe(1);
  });

  it("puts in tier 0 only the top tracks' videos played in the summary year", async () => {
    const r = await makeResult();
    const rec = r.recordings[0];
    // the same recording under another video, watched only in another year (or never): not sent
    rec.videoIds.push("otheryear01");
    const t0 = videoWork(r).find((w) => w.tier === 0)!.ids;
    expect(t0).toContain(rec.videoIds[0]);
    expect(t0).not.toContain("otheryear01");
  });

  it("puts videos without an artist and saved videos without an artist in tier 3", async () => {
    const r = await makeResult();
    r.events.videoId[5] = "noartist001";
    r.events.artist[5] = -1;
    r.saved.push({ videoId: "savednoart1", addedAt: 0, playlists: 1, bulk: false, played: false, artist: -1 });
    const t3 = videoWork(r).find((w) => w.tier === 3)!.ids;
    expect(t3).toContain("noartist001");
    expect(t3).toContain("savednoart1");
  });
});

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-09T12:00:00Z");
function snap(tv: string, o: { artists?: Record<string, SnapArtist>; tracks?: Record<string, SnapTrack>; videos?: Record<string, SnapVideo> }) {
  const s: Snapshot = {
    manifest: { id: "snap00000001", taxonomyVersion: tv, builtAt: 0, counts: { artists: 0, tracks: 0, videos: 0 } },
    artist: (k) => o.artists?.[k],
    track: (k) => o.tracks?.[k],
    video: (id) => o.videos?.[id],
  };
  return async () => s;
}
const snapArtist = (name: string, status: SnapArtist["status"] = "ok"): SnapArtist => ({
  name, image: null, fans: 5, microgenres: [{ id: "snap-genre", pl: "s", en: "s", weight: 1 }], scene: null, city: null, approximate: false, status, checkedAt: 0,
});
const snapTrack = (status: SnapTrack["status"] = "ok", durationSec = 111): SnapTrack => ({ album: "Snap", cover: null, durationSec, year: 2001, guests: [], status, checkedAt: 0 });
const sentReal = (calls: Call[], kind: Call["kind"]) =>
  calls.filter((c) => c.kind === kind).flatMap((c) => c.items).filter((i) => {
    if (typeof i === "string") return !i.startsWith("d0");
    if ("key" in (i as object)) return !(i as ArtistItem).key.startsWith("decoy");
    return !(i as TrackItem).artistKey.startsWith("decoy");
  });
const progressOf = async (store: ReturnType<typeof createMemoryStore>, r: ExtractResult) => (await store.get(`enrich-progress:${r.createdAt}`)) as Progress;
const memKey = (artistKey: string, title: string) => `${artistKey}|${normKey(cleanTitle(title))}`;

describe("createEnricher: memory snapshot", () => {
  it("takes every artist from the snapshot without asking the Worker and keeps them in the saved progress", async () => {
    const r = await makeResult();
    const artists = Object.fromEntries(r.enrichQueue.map((c) => [c.key, snapArtist(c.name)]));
    const t = setup({}, { snapshot: snap("v1", { artists }) });
    await t.enricher.run(r, t.onState);
    expect(t.count.artists).toBe(0);
    const p = await progressOf(t.store, r);
    expect(Object.keys(p.artists).length).toBe(r.enrichQueue.length);
    expect(p.taxonomyVersion).toBe("v1");
    expect(p.artists[r.enrichQueue[0].key]).toMatchObject({ key: r.enrichQueue[0].key, name: r.enrichQueue[0].name, status: "ok" });
    expect((p.artists[r.enrichQueue[0].key] as unknown as { checkedAt?: number }).checkedAt).toBeUndefined();
    const so = await enrichmentSoFar(t.store, r);
    expect(Object.keys(so.artists).length).toBe(r.enrichQueue.length);
    expect(so.taxonomyVersion).toBe("v1");
  });

  it("keeps snapshot artists when the Worker answers the same taxonomy version, and never resends them", async () => {
    const r = await makeResult();
    const half = r.enrichQueue.slice(0, 6);
    const t = setup({}, { snapshot: snap("v1", { artists: Object.fromEntries(half.map((c) => [c.key, snapArtist(c.name)])) }) });
    const done = await t.enricher.run(r, t.onState);
    const sent = sentReal(t.calls, "artists").map((i) => (i as ArtistItem).key);
    expect(sent.sort()).toEqual(r.enrichQueue.slice(6).map((c) => c.key).sort());
    for (const c of half) expect(done.artists[c.key].microgenres[0].id).toBe("snap-genre");
    expect(Object.keys(done.artists).length).toBe(r.enrichQueue.length);
  });

  it("never sends the history when the snapshot and /known disagree on the taxonomy version: retries with a fresh /known, then the error state", async () => {
    const r = await makeResult();
    const t = setup({}, { snapshot: snap("v0", { artists: Object.fromEntries(r.enrichQueue.map((c) => [c.key, snapArtist(c.name)])) }) });
    await t.enricher.run(r, t.onState);
    expect(t.slept).toEqual([2000, 4000, 8000]);
    expect(t.knownCalls).toEqual([false, true, true, true]);
    expect(t.states.at(-1)?.phase).toBe("error");
    expect(t.calls).toEqual([]);
  });

  it("goes on from the snapshot once a fresh /known agrees with it (a deploy in progress, a cached /known)", async () => {
    const r = await makeResult();
    const artists = Object.fromEntries(r.enrichQueue.map((c) => [c.key, snapArtist(c.name)]));
    const t = setup({ knownVersion: (n) => (n === 1 ? "v0" : "v1") }, { snapshot: snap("v1", { artists }) });
    const e = await t.enricher.run(r, t.onState);
    expect(t.slept).toEqual([2000]);
    expect(t.knownCalls).toEqual([false, true]);
    expect(sentReal(t.calls, "artists")).toEqual([]);
    expect(Object.keys(e.artists).length).toBe(r.enrichQueue.length);
    expect(t.states.at(-1)?.phase).toBe("done");
  });

  it("keeps the snapshot's artists when the Worker answers another taxonomy version mid-run: retries the batch, then the error state", async () => {
    const r = await makeResult();
    const half = r.enrichQueue.slice(0, 6);
    const t = setup({ version: () => "v2" }, { snapshot: snap("v1", { artists: Object.fromEntries(half.map((c) => [c.key, snapArtist(c.name)])) }) });
    const e = await t.enricher.run(r, t.onState);
    expect(t.slept).toEqual([2000, 4000, 8000]);
    expect(t.states.at(-1)?.phase).toBe("error");
    const sent = new Set(sentReal(t.calls, "artists"));
    for (const c of half) expect(sent.has(c.key), c.key).toBe(false);
    expect(sent.size).toBeLessThanOrEqual(BATCH.artists);
    for (const c of half) expect(e.artists[c.key]?.name).toBe(c.name);
  });

  it("takes a recent snapshot not-found as an answer, sends it bare when /known has it, and asks again after 30 days", async () => {
    const r = await makeResult();
    const [fresh, inKnown, old] = r.enrichQueue;
    const nf = (name: string, checkedAt: number): SnapArtist => ({ ...snapArtist(name, "not-found"), checkedAt });
    const artists = { [fresh.key]: nf(fresh.name, NOW - 10 * DAY), [inKnown.key]: nf(inKnown.name, NOW - 10 * DAY), [old.key]: nf(old.name, NOW - 31 * DAY) };
    const t = setup({ known: { ...KNOWN, artists: [...KNOWN.artists, inKnown.key] } }, { now: NOW, snapshot: snap("v1", { artists }) });
    await t.enricher.run(r, t.onState);
    const sent = sentReal(t.calls, "artists") as ArtistItem[];
    expect(sent.map((i) => i.key)).not.toContain(fresh.key);
    expect((await progressOf(t.store, r)).artists[fresh.key]).toMatchObject({ key: fresh.key, status: "not-found" });
    expect(sent.find((i) => i.key === inKnown.key)).toEqual({ key: inKnown.key, name: inKnown.key, channelIds: [], sampleTitles: [] });
    expect(sent.find((i) => i.key === old.key)?.name).toBe(old.name);
  });

  it("fills two real titles with one memory key, each with its own title, and gives their videos the Deezer length", async () => {
    const r = await makeResult();
    const a0 = r.artists[r.recordings[0].artist];
    r.recordings[1].title = `${r.recordings[0].title} (Official Video)`;
    expect(r.recordings[1].artist).toBe(r.recordings[0].artist);
    const mk = memKey(a0.key, r.recordings[0].title);
    expect(memKey(a0.key, r.recordings[1].title)).toBe(mk);
    const vids = [...r.recordings[0].videoIds, ...r.recordings[1].videoIds];
    const t = setup({ noYoutube: new Set(vids) }, { snapshot: snap("v1", { tracks: { [mk]: snapTrack() } }) });
    await t.enricher.run(r, t.onState);
    const p = await progressOf(t.store, r);
    for (const rec of [r.recordings[0], r.recordings[1]]) {
      expect(p.tracks[trackKey({ artistKey: a0.key, title: rec.title })]).toMatchObject({ title: rec.title, album: "Snap", artistKey: a0.key });
    }
    for (const v of vids) expect(p.durations[v]).toEqual({ sec: 111, source: "deezer" });
    const sent = sentReal(t.calls, "tracks") as TrackItem[];
    expect(sent.some((i) => i.artistKey === a0.key && memKey(i.artistKey, i.title) === mk)).toBe(false);
  });

  it("takes a recent snapshot not-found track as an answer, sends it bare when /known has it, and asks again after 30 days", async () => {
    const r = await makeResult();
    const recs = r.recordings.slice(0, 3);
    const keyOf = (i: number) => memKey(r.artists[recs[i].artist].key, recs[i].title);
    const nf = (checkedAt: number): SnapTrack => ({ ...snapTrack("not-found"), checkedAt });
    const tracks = { [keyOf(0)]: nf(NOW - 10 * DAY), [keyOf(1)]: nf(NOW - 10 * DAY), [keyOf(2)]: nf(NOW - 31 * DAY) };
    const t = setup({ known: { ...KNOWN, tracks: [...KNOWN.tracks, keyOf(1)] } }, { now: NOW, snapshot: snap("v1", { tracks }) });
    await t.enricher.run(r, t.onState);
    const sent = sentReal(t.calls, "tracks") as TrackItem[];
    const a = (i: number) => r.artists[recs[i].artist].key;
    expect(sent.some((x) => x.artistKey === a(0) && memKey(x.artistKey, x.title) === keyOf(0))).toBe(false);
    expect((await progressOf(t.store, r)).tracks[trackKey({ artistKey: a(0), title: recs[0].title })]).toMatchObject({ status: "not-found", title: recs[0].title });
    expect(sent).toContainEqual({ artistKey: a(1), artistName: a(1), title: keyOf(1).split("|")[1] });
    expect(sent.some((x) => x.artistKey === a(2) && x.title === recs[2].title)).toBe(true);
  });

  it("settles a 0-second snapshot video without a length and sends a 31-day-old one to the Worker", async () => {
    const r = await makeResult();
    const [zero, old, fresh] = [...realIds(r)].slice(0, 3);
    const t = setup({}, { now: NOW, snapshot: snap("v1", { videos: { [zero]: [0, NOW - DAY], [old]: [500, NOW - 31 * DAY], [fresh]: [400, NOW - 20 * DAY] } }) });
    await t.enricher.run(r, t.onState);
    const sent = sentReal(t.calls, "videos") as string[];
    expect(sent).not.toContain(zero);
    expect(sent).not.toContain(fresh);
    expect(sent).toContain(old);
    const p = await progressOf(t.store, r);
    expect(p.doneVideos).toContain(zero);
    expect(p.durations[zero]?.source).not.toBe("youtube"); // a Deezer length from its track may still come
    expect(p.durations[fresh]).toEqual({ sec: 400, source: "youtube" });
  });

  it("retries a broken snapshot part, then ends in the error state without sending anything", async () => {
    const r = await makeResult();
    const f = (async (u: RequestInfo | URL) =>
      String(u).endsWith("current.json")
        ? new Response(JSON.stringify({ id: "x", taxonomyVersion: "v1", builtAt: 0, counts: {} }), { headers: { "content-type": "application/json" } })
        : new Response("<html>", { headers: { "content-type": "text/html" } })) as typeof fetch;
    const t = setup({}, { snapshot: () => loadSnapshot(f) });
    await t.enricher.run(r, t.onState);
    expect(t.slept).toEqual([2000, 4000, 8000]);
    expect(t.states.at(-1)?.phase).toBe("error");
    expect(t.calls).toEqual([]);
  });
});

describe("createEnricher: decoys", () => {
  it("never sends fewer decoys than real items, shrinking batches to a small pool", async () => {
    const r = await makeResult(10);
    const known = { ...KNOWN, artists: ["decoy a", "decoy b", "decoy c"] };
    const t = setup({}, { snapshot: async () => emptySnapshot() });
    t.api.known = async () => known;
    await t.enricher.run(r, t.onState);
    const calls = t.calls.filter((c) => c.kind === "artists");
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) {
      const keys = c.items.map((i) => (i as ArtistItem).key);
      const decoys = keys.filter((k) => k.startsWith("decoy")).length;
      expect(decoys).toBeGreaterThanOrEqual(keys.length - decoys);
    }
    expect(sentReal(t.calls, "artists").length).toBe(r.enrichQueue.length);
  });

  it("sends an item asked again with the same decoys", async () => {
    const r = await makeResult();
    const t = setup();
    const base = t.api.artists;
    const held = r.enrichQueue[0].key;
    let first = true;
    t.api.artists = async (items) => {
      const res = await base(items);
      if (!first || !items.some((i) => i.key === held)) return res;
      first = false;
      return { ...res, done: res.done.filter((d) => d.key !== held), pending: [held], retryAfterSec: 5 };
    };
    await t.enricher.run(r, t.onState);
    const withHeld = t.calls.filter((c) => c.kind === "artists" && c.items.some((i) => (i as ArtistItem).key === held));
    expect(withHeld.length).toBe(2);
    const decoysOf = (c: Call) => new Set(c.items.map((i) => (i as ArtistItem).key).filter((k) => k.startsWith("decoy")));
    const again = [...decoysOf(withHeld[1])];
    expect(again.length).toBe(1);
    expect(decoysOf(withHeld[0]).has(again[0])).toBe(true);
  });
});
