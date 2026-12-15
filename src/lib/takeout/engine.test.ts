import { describe, expect, it } from "vitest";
import { asFile, fmt, makeDays, makeHtml, makeZip, MULTI_YEAR, multiYearHistory } from "../__fixtures__/synthetic";
import { createExtractStore, createMemoryStore } from "../extract/store";
import { TakeoutError } from "./errors";
import { TakeoutEngine } from "./engine";
import { emptySnapshot } from "../enrich/snapshot";
import { knownDurationsOf } from "../extract/extract";

const zipOf = (days: number, perDay: number) =>
  asFile(makeZip({ "Takeout/YouTube/history/watch-history.html": makeHtml(makeDays(new Date(2026, 0, 10), days, perDay, fmt.en)) }), "t.zip");

describe("TakeoutEngine storage", () => {
  it("stores the extract after the cards are built", async () => {
    const store = createExtractStore(createMemoryStore());
    await new TakeoutEngine(store).parse([zipOf(40, 5)]);
    expect((await store.loadExtract())?.summaryYear).toBe(2026);
  });

  it("stores nothing when there is too little music", async () => {
    const store = createExtractStore(createMemoryStore());
    await expect(new TakeoutEngine(store).parse([zipOf(7, 5)])).rejects.toBeInstanceOf(TakeoutError);
    expect(await store.loadExtract()).toBeNull();
  });

  it("does not overwrite the stored extract when a later upload fails", async () => {
    const store = createExtractStore(createMemoryStore());
    await new TakeoutEngine(store).parse([zipOf(40, 5)]);
    const before = (await store.loadExtract())!.createdAt;
    await expect(new TakeoutEngine(store).parse([zipOf(7, 5)])).rejects.toBeInstanceOf(TakeoutError);
    expect((await store.loadExtract())!.createdAt).toBe(before);
  });
});

const zipWithSaved = () =>
  asFile(
    makeZip({
      "Takeout/YouTube/history/watch-history.html": makeHtml(makeDays(new Date(2026, 0, 10), 40, 5, fmt.en)),
      "Takeout/YouTube/playlists/chill-videos.csv": "Identyfikator filmu,Sygnatura czasowa utworzenia filmu z playlisty\nzzzzzzzzzzz,2026-02-01T10:00:00+00:00\n",
    }),
    "t.zip"
  );

describe("TakeoutEngine background titles (oEmbed)", () => {
  const fetcher = async () => ({ title: "Glass Hours", author_name: "Nova Fjord - Topic" });

  it("fills titles of saved, never played videos and stores them", async () => {
    const store = createExtractStore(createMemoryStore());
    const engine = new TakeoutEngine(store, fetcher);
    await engine.parse([zipWithSaved()]);
    await engine.completeSaved();
    const saved = (await store.loadExtract())!.saved.find((x) => x.videoId === "zzzzzzzzzzz");
    expect(saved?.title).toBe("Glass Hours");
  });

  it("does not bring deleted data back", async () => {
    const store = createExtractStore(createMemoryStore());
    const engine = new TakeoutEngine(store, fetcher);
    await engine.parse([zipWithSaved()]);
    await store.clearExtract();
    await engine.completeSaved();
    expect(await store.loadExtract()).toBeNull();
  });

  it("does not overwrite the extract of a newer upload", async () => {
    const store = createExtractStore(createMemoryStore());
    const old = new TakeoutEngine(store, fetcher);
    await old.parse([zipWithSaved()]);
    await new Promise((r) => setTimeout(r, 5));
    await new TakeoutEngine(store).parse([zipOf(40, 5)]);
    const newer = (await store.loadExtract())!.createdAt;
    await old.completeSaved();
    expect((await store.loadExtract())!.createdAt).toBe(newer);
  });
});

describe("TakeoutEngine enrichment", () => {
  type Api = import("../enrich/api").EnrichApi;
  const known = { taxonomyVersion: "v1", parts: 1, artists: ["decoy"], videos: ["decoy000001"], channels: [], tracks: ["decoy|song"] };
  function fakeApi(o: { limit?: boolean; gate?: Promise<void> } = {}) {
    const calls: string[] = [];
    let artistCalls = 0;
    const api: Api = {
      known: async () => (calls.push("known"), known),
      artists: async (items) => {
        calls.push("artists");
        if (++artistCalls === 2 && o.gate) await o.gate;
        return {
          taxonomyVersion: "v1",
          done: items.map((i) => ({ key: i.key, name: i.name, image: `https://cdn.example/${encodeURIComponent(i.key)}.jpg`, fans: 1, microgenres: [{ id: "g", pl: "gatunek", en: "genre", weight: 1 }], scene: null, city: "london", approximate: false, status: "ok" as const })),
          pending: [],
          limit: null,
        };
      },
      tracks: async (items) => (calls.push("tracks"), { done: items.map((i) => ({ artistKey: i.artistKey, title: i.title, album: null, cover: null, durationSec: 200, year: 2020, guests: [], status: "ok" as const })), pending: [], limit: null }),
      videos: async (ids) => {
        calls.push("videos");
        if (o.limit) return { durations: {}, pending: ids, limit: { kind: "youtube" as const, resetsAt: "2026-12-07T08:00:00.000Z" } };
        return { durations: Object.fromEntries(ids.map((id) => [id, { sec: 240, source: "youtube" as const }])), pending: [], limit: null };
      },
    };
    return { api, calls };
  }
  const setup = (api: Api, kv = createMemoryStore(), store = createExtractStore(createMemoryStore())) =>
    new TakeoutEngine(store, null, { api, kv, fetchImage: async (u) => `data:image/jpeg;base64,${u.length}`, batch: { artists: 1 }, snapshot: async () => emptySnapshot() });

  it("passes a limit state on and does not throw or show cards", async () => {
    const { api } = fakeApi({ limit: true });
    const engine = setup(api);
    await engine.parse([zipOf(40, 5)]);
    const states: string[] = [];
    const datasets: unknown[] = [];
    await engine.enrich((s) => states.push(s.phase), (d) => datasets.push(d), { includeRegularYt: true });
    expect(states.at(-1)).toBe("waiting-limit");
    expect(datasets).toEqual([]);
  });

  it("sends nothing at all when enrichment is switched off", async () => {
    let requests = 0;
    const { httpApi } = await import("../enrich/api");
    const engine = setup(httpApi("", (async () => (requests++, new Response("{}"))) as typeof fetch));
    await engine.parse([zipOf(40, 5)]);
    await engine.enrich(() => {}, () => {}, { includeRegularYt: true, enabled: false });
    expect(await engine.resume(() => {}, () => {}, { includeRegularYt: true, enabled: false })).toBe(false);
    expect(requests).toBe(0);
  });

  it("resumes an unfinished enrichment by itself when the app opens", async () => {
    const kv = createMemoryStore();
    const store = createExtractStore(createMemoryStore());
    const first = fakeApi({ limit: true });
    const a = setup(first.api, kv, store);
    await a.parse([zipOf(40, 5)]);
    await a.enrich(() => {}, () => {}, { includeRegularYt: true }); // stops at the limit: artists done, videos not

    const second = fakeApi();
    const b = setup(second.api, kv, store);
    const datasets: { top_artists: { image: string | null }[] }[] = [];
    expect(await b.resume(() => {}, (d) => datasets.push(d), { includeRegularYt: true })).toBe(true);
    expect(second.calls).toContain("videos");
    expect(datasets.length).toBe(1);

    const third = fakeApi();
    const c = setup(third.api, kv, store);
    expect(await c.resume(() => {}, () => {}, { includeRegularYt: true })).toBe(false);
    expect(third.calls).toEqual(["known"]);
  });

  it("does not resume over a saved result from another upload", async () => {
    const kv = createMemoryStore();
    const store = createExtractStore(createMemoryStore());
    const a = setup(fakeApi({ limit: true }).api, kv, store);
    const extractId = (await a.parse([zipOf(40, 5)])).dataset.meta.extract_id;
    await a.enrich(() => {}, () => {}, { includeRegularYt: true }); // stops at the limit: unfinished

    const other = fakeApi();
    const b = setup(other.api, kv, store);
    const datasets: unknown[] = [];
    expect(await b.resume(() => {}, (d) => datasets.push(d), { includeRegularYt: true, extractId: "another-upload" })).toBe(false);
    expect(datasets).toEqual([]);
    expect(other.calls).toEqual([]);

    const same = fakeApi();
    const c = setup(same.api, kv, store);
    expect(await c.resume(() => {}, (d) => datasets.push(d), { includeRegularYt: true, extractId })).toBe(true);
    expect(datasets.length).toBe(1);
  });

  it("loads the stored extract after a tab closed before any cards, and carries on enriching", async () => {
    const kv = createMemoryStore();
    const store = createExtractStore(createMemoryStore());
    const first = fakeApi({ limit: true });
    const a = setup(first.api, kv, store);
    const parsed = await a.parse([zipOf(40, 5)]);
    await a.enrich(() => {}, () => {}, { includeRegularYt: true }); // limit, no cards; the tab closes

    const second = fakeApi();
    const b = setup(second.api, kv, store);
    const loaded = await b.load();
    expect(loaded?.info).toEqual({ ...parsed.info, historyEntriesFound: loaded!.info.historyEntriesFound });
    expect(loaded?.dataset.meta.year).toBe(2026);
    const datasets: unknown[] = [];
    await b.enrich(() => {}, (d) => datasets.push(d), { includeRegularYt: true });
    expect(second.calls).toContain("videos");
    expect(second.calls).not.toContain("artists"); // already answered before the tab closed
    expect(datasets.length).toBe(1);
  });

  it("still shows the cards with photos when the saved videos' titles arrive while enrichment runs", async () => {
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    const { api } = fakeApi({ gate });
    const store = createExtractStore(createMemoryStore());
    const engine = new TakeoutEngine(store, async () => ({ title: "Glass Hours", author_name: "Nova Fjord - Topic" }), {
      api,
      kv: createMemoryStore(),
      fetchImage: async (u) => `data:image/jpeg;base64,${u.length}`,
      batch: { artists: 1 },
      snapshot: async () => emptySnapshot(),
    });
    await engine.parse([zipWithSaved()]);
    const datasets: { top_artists: { image: string | null }[] }[] = [];
    // as the worker does: titles in the background right after parsing, enrichment at the same time
    const run = engine.enrich(() => {}, (d) => datasets.push(d), { includeRegularYt: true });
    await engine.completeSaved();
    open();
    await run;
    expect(datasets.length).toBe(1);
    expect(datasets[0].top_artists[0].image).toMatch(/^data:image/);
    const stored = (await store.loadExtract())!;
    expect(stored.saved.find((x) => x.videoId === "zzzzzzzzzzz")?.title).toBe("Glass Hours");
  });

  it("keeps both the lengths and the saved videos' titles when enrichment ends first", async () => {
    const { api } = fakeApi();
    const store = createExtractStore(createMemoryStore());
    let release!: () => void;
    const slow = new Promise<void>((r) => (release = r));
    const engine = new TakeoutEngine(store, async () => (await slow, { title: "Glass Hours", author_name: "Nova Fjord - Topic" }), {
      api,
      kv: createMemoryStore(),
      fetchImage: async (u) => `data:image/jpeg;base64,${u.length}`,
      snapshot: async () => emptySnapshot(),
    });
    await engine.parse([zipWithSaved()]);
    const titles = engine.completeSaved();
    await engine.enrich(() => {}, () => {}, { includeRegularYt: true });
    release();
    await titles;
    const stored = (await store.loadExtract())!;
    expect(stored.saved.find((x) => x.videoId === "zzzzzzzzzzz")?.title).toBe("Glass Hours");
    expect([...knownDurationsOf(stored).values()].some((d) => d.source === "youtube")).toBe(true);
  });

  it("load gives null when nothing is stored", async () => {
    expect(await setup(fakeApi().api).load()).toBeNull();
  });

  it("shows partial cards on request and rebuilds them with photos at the end", async () => {
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    const { api } = fakeApi({ gate });
    const engine = setup(api);
    await engine.parse([zipOf(40, 5)]);
    const datasets: { top_artists: { image: string | null }[] }[] = [];
    const run = engine.enrich(() => {}, (d) => datasets.push(d), { includeRegularYt: true });
    await new Promise((r) => setTimeout(r, 20));
    await engine.showNow({ includeRegularYt: true });
    expect(datasets.length).toBe(1);
    open();
    await run;
    expect(datasets.length).toBe(2);
    expect(datasets[1].top_artists[0].image).toMatch(/^data:image/);
  });
});

describe("TakeoutEngine year switch and channel exclusions", () => {
  const multiZip = () => asFile(makeZip({ "Takeout/YouTube/history/watch-history.html": makeHtml(multiYearHistory()) }), "t.zip");
  const artistsOf = (d: { top_artists: { name: string }[] }) => d.top_artists.map((a) => a.name);

  it("gives the years and the suspect channels, also to a fresh engine after a reload", async () => {
    const store = createExtractStore(createMemoryStore());
    await new TakeoutEngine(store).parse([multiZip()]);
    const c = await new TakeoutEngine(store).choices();
    expect(c?.year).toBe(2026);
    expect(c?.years.map((y) => y.year)).toEqual([2026, 2025]);
    expect(c?.channels.map((x) => x.name)).toEqual(["Chill Corner", "Bass Vault"]);
  });

  it("gives null when no extract can be loaded", async () => {
    expect(await new TakeoutEngine(createExtractStore(createMemoryStore())).choices()).toBeNull();
    const kv = createMemoryStore();
    await kv.put("extract-result", { schemaVersion: 0 });
    expect(await new TakeoutEngine(createExtractStore(kv)).choices()).toBeNull();
  });

  it("rebuilds the cards for another year and stores it", async () => {
    const store = createExtractStore(createMemoryStore());
    await new TakeoutEngine(store).parse([multiZip()]);
    const engine = new TakeoutEngine(store); // after a reload: nothing parsed in this engine
    const res = await engine.setYear(2025, { includeRegularYt: true });
    expect(res.dataset.meta.year).toBe(2025);
    expect(artistsOf(res.dataset)).toEqual(expect.arrayContaining(MULTI_YEAR.older));
    expect(artistsOf(res.dataset)).not.toEqual(expect.arrayContaining(MULTI_YEAR.recent));
    expect(res.choices.year).toBe(2025);
    expect(res.choices.channels.map((x) => [x.name, x.plays])).toEqual([["Chill Corner", 5]]);
    expect((await store.loadExtract())?.summaryYear).toBe(2025);
    // the regular-YouTube toggle keeps the chosen year
    expect((await engine.recompute({ includeRegularYt: false })).meta.year).toBe(2025);
  });

  it("refuses a year without enough plays", async () => {
    const store = createExtractStore(createMemoryStore());
    const engine = new TakeoutEngine(store);
    await engine.parse([multiZip()]);
    await expect(engine.setYear(2024, { includeRegularYt: true })).rejects.toBeInstanceOf(TakeoutError);
    expect((await store.loadExtract())?.summaryYear).toBe(2026);
  });

  it("excludes a channel from the cards, stores it, and restores it", async () => {
    const store = createExtractStore(createMemoryStore());
    const engine = new TakeoutEngine(store);
    const parsed = await engine.parse([multiZip()]);
    const id = (await engine.choices())!.channels[0].id;
    const off = await engine.setExclusions([id], { includeRegularYt: true });
    expect(off.regularYtPlays).toBe(parsed.info.regularYtPlays - 12);
    expect(off.choices.channels.find((c) => c.id === id)?.excluded).toBe(true);
    expect((await store.loadExtract())?.exclusions.channels).toEqual([id]);
    const on = await engine.setExclusions([], { includeRegularYt: true });
    expect(on.regularYtPlays).toBe(parsed.info.regularYtPlays);
    expect((await store.loadExtract())?.exclusions.channels).toEqual([]);
  });
});

describe("TakeoutEngine new cards (spec etap 3, batch 1)", () => {
  const multiZip = () => asFile(makeZip({ "Takeout/YouTube/history/watch-history.html": makeHtml(multiYearHistory()) }), "t.zip");

  it("every rebuild carries the new cards' data, for the year shown", async () => {
    const store = createExtractStore(createMemoryStore());
    const engine = new TakeoutEngine(store);
    const { dataset } = await engine.parse([multiZip()]);
    expect(dataset.drop?.previous_year).toBe(true);
    expect(dataset.drop?.artists.map((a) => a.name).sort()).toEqual([...MULTI_YEAR.older].sort());
    expect(dataset.most_loyal?.artists.length).toBeGreaterThan(0);
    expect(dataset.comebacks).toBeDefined();
    expect(dataset.loop_of_year).toBeDefined();
    expect((await engine.recompute({ includeRegularYt: false })).drop?.artists.length).toBe(2);
    const y2025 = await new TakeoutEngine(store).setYear(2025, { includeRegularYt: true });
    // 2024 has 6 plays: a previous year, but nobody with enough plays to drop
    expect(y2025.dataset.drop).toMatchObject({ previous_year: true, artists: [] });
    const loaded = await new TakeoutEngine(store).load();
    expect(loaded?.dataset.most_loyal).toBeDefined();
  });
});

describe("TakeoutEngine enrichment after a year switch", () => {
  const multiZip = () => asFile(makeZip({ "Takeout/YouTube/history/watch-history.html": makeHtml(multiYearHistory()) }), "t.zip");
  function api(o: { gate?: Promise<void> } = {}) {
    const asked: string[] = [];
    const a: import("../enrich/api").EnrichApi = {
      known: async () => ({ taxonomyVersion: "v1", parts: 1, artists: ["decoy"], videos: ["decoy000001"], channels: [], tracks: ["decoy|song"] }),
      artists: async (items) => {
        asked.push(...items.map((i) => i.name));
        if (o.gate) await o.gate;
        return {
          taxonomyVersion: "v1",
          done: items.map((i) => ({ key: i.key, name: i.name, image: `https://cdn.example/${encodeURIComponent(i.key)}.jpg`, fans: 1, microgenres: [], scene: null, city: null, approximate: false, status: "ok" as const })),
          pending: [],
          limit: null,
        };
      },
      tracks: async (items) => ({ done: items.map((i) => ({ artistKey: i.artistKey, title: i.title, album: null, cover: null, durationSec: 200, year: 2020, guests: [], status: "ok" as const })), pending: [], limit: null }),
      videos: async (ids) => ({ durations: Object.fromEntries(ids.map((id) => [id, { sec: 240, source: "youtube" as const }])), pending: [], limit: null }),
    };
    return { api: a, asked };
  }
  const env = (a: import("../enrich/api").EnrichApi) => ({ api: a, kv: createMemoryStore(), fetchImage: async (u: string) => `data:image/jpeg;base64,${u.length}`, snapshot: async () => emptySnapshot() });

  it("asks about the new year's artists and gives cards of that year", async () => {
    const { api: a, asked } = api();
    const store = createExtractStore(createMemoryStore());
    const engine = new TakeoutEngine(store, null, env(a));
    await engine.parse([multiZip()]);
    await engine.setYear(2025, { includeRegularYt: true });
    const datasets: { meta: { year: number } }[] = [];
    await engine.enrich(() => {}, (d) => datasets.push(d), { includeRegularYt: true });
    expect(asked).toEqual(expect.arrayContaining(MULTI_YEAR.older));
    expect(datasets.at(-1)?.meta.year).toBe(2025);
    expect((await store.loadExtract())?.summaryYear).toBe(2025);
  });

  it("drops a run started before the switch: it neither gives cards nor stores the old year", async () => {
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    const { api: a } = api({ gate });
    const store = createExtractStore(createMemoryStore());
    const engine = new TakeoutEngine(store, null, env(a));
    await engine.parse([multiZip()]);
    const old: unknown[] = [];
    const run = engine.enrich(() => {}, (d) => old.push(d), { includeRegularYt: true });
    await new Promise((r) => setTimeout(r, 10));
    await engine.setYear(2025, { includeRegularYt: true });
    open();
    await run;
    expect(old).toEqual([]);
    expect((await store.loadExtract())?.summaryYear).toBe(2025);
  });

  it("keeps the exclusions made while a run was going on", async () => {
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    const { api: a } = api({ gate });
    const store = createExtractStore(createMemoryStore());
    const engine = new TakeoutEngine(store, null, env(a));
    await engine.parse([multiZip()]);
    const run = engine.enrich(() => {}, () => {}, { includeRegularYt: true });
    await new Promise((r) => setTimeout(r, 10));
    const id = (await engine.choices())!.channels[0].id;
    await engine.setExclusions([id], { includeRegularYt: true });
    open();
    await run;
    expect((await store.loadExtract())?.exclusions.channels).toEqual([id]);
  });

  it("never saves a stale copy over a result another worker stored after this one loaded it", async () => {
    const kv = createMemoryStore();
    const store = createExtractStore(createMemoryStore());
    await new TakeoutEngine(store).parse([multiZip()]);
    const panel = new TakeoutEngine(store, null, { ...env(api().api), kv });
    await panel.choices(); // the panel's worker loads its copy after a reload
    const resumed = new TakeoutEngine(store, null, { ...env(api().api), kv });
    await resumed.resume(() => {}, () => {}, { includeRegularYt: true }); // the boot-time run ends and stores lengths
    expect([...knownDurationsOf((await store.loadExtract())!).values()].some((d) => d.source === "youtube")).toBe(true);
    const id = (await panel.choices())!.channels[0].id;
    const res = await panel.setExclusions([id], { includeRegularYt: true });
    const stored = (await store.loadExtract())!;
    expect(stored.exclusions.channels).toEqual([id]);
    expect([...knownDurationsOf(stored).values()].some((d) => d.source === "youtube")).toBe(true);
    // and the panel's cards use the enrichment the other worker stored
    expect(res.dataset.top_artists.some((a) => a.image?.startsWith("data:image"))).toBe(true);
  });
});
