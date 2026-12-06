import { describe, expect, it } from "vitest";
import { retime as realRetime } from "../extract/extract";
import { createMemoryStore } from "../extract/store";
import type { KnownDurations } from "../extract/timing";
import type { ExtractResult } from "../extract/types";
import { ApiError, type ArtistItem, type EnrichApi, type KnownResponse, type TrackItem } from "./api";
import { trackKey, videoWork } from "./batches";
import { cleanTitle, normKey } from "../../../worker/enrich/match";
import { createEnricher, type EnrichState, type Locks } from "./client";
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
  const api: EnrichApi = {
    known: async () => o.known ?? KNOWN,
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
  return { api, calls, count, maxInFlight: () => maxInFlight };
}

const BATCH = { artists: 4, tracks: 10, videos: 4 };

function setup(o: FakeOpts = {}, extra: { locks?: Locks; store?: ReturnType<typeof createMemoryStore> } = {}) {
  const fake = fakeApi(o);
  const store = extra.store ?? createMemoryStore();
  const retimes: KnownDurations[] = [];
  const slept: number[] = [];
  const states: EnrichState[] = [];
  const enricher = createEnricher({
    api: fake.api,
    store,
    rnd: seeded(),
    now: () => 0,
    sleep: async (ms) => void slept.push(ms),
    retime: (r: ExtractResult, d: KnownDurations) => {
      retimes.push(new Map(d));
      return realRetime(r, d);
    },
    batch: BATCH,
    locks: extra.locks,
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
