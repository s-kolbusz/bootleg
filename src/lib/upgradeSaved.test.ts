import { describe, expect, it, vi } from "vitest";
import { asFile, makeHtml, makeZip, multiYearHistory } from "./__fixtures__/synthetic";
import { createExtractStore, createMemoryStore } from "./extract/store";
import { TakeoutEngine } from "./takeout/engine";
import { evaluatePool, lacksNewCardData, NEW_CARDS } from "./cards/pool";
import type { Rebuilt, SavedResult } from "./persist";
import type { WrappedDataset } from "../types/wrapped";
import { createUpgradeMarks, upgradeSavedResult } from "./upgradeSaved";

const multiZip = () => asFile(makeZip({ "Takeout/YouTube/history/watch-history.html": makeHtml(multiYearHistory()) }), "t.zip");

/** The dataset as an app version before the new cards saved it. */
function oldDataset(d: WrappedDataset): WrappedDataset {
  const out = { ...d };
  delete out.most_loyal;
  delete out.loop_of_year;
  delete out.comebacks;
  delete out.rise;
  delete out.drop;
  delete out.first_track;
  delete out.top_guest;
  delete out.year_long_track;
  delete out.long_forms;
  delete out.searched;
  return out;
}
/** The dataset as saved after batch 1 and before batch 2: only the batch 2 fields are missing. */
function batch1Dataset(d: WrappedDataset): WrappedDataset {
  const out = { ...d };
  delete out.first_track;
  delete out.top_guest;
  delete out.year_long_track;
  delete out.long_forms;
  delete out.searched;
  return out;
}
const saved = (dataset: WrappedDataset, includeRegularYt = true): SavedResult => ({ dataset, regularYtPlays: 0, includeRegularYt, savedAt: 1 });

describe("old saved results (spec etap 3, ch. 8, U13)", () => {
  it("with a stored extraction: rebuilt for the saved year, the new cards get their data", async () => {
    const store = createExtractStore(createMemoryStore());
    const { dataset } = await new TakeoutEngine(store).parse([multiZip()]);
    const old = oldDataset(dataset);
    expect(evaluatePool(old).filter((e) => (NEW_CARDS as readonly string[]).includes(e.id)).every((e) => !e.hasData)).toBe(true);

    const engine = new TakeoutEngine(store); // after a reload: nothing in memory
    const setYear = vi.spyOn(engine, "setYear");
    const dispose = vi.spyOn(engine, "dispose");
    const up = (await upgradeSavedResult(saved(old, false), () => engine)) as Rebuilt | null;
    expect(setYear).toHaveBeenCalledWith(2026, { includeRegularYt: false });
    expect(up?.includeRegularYt).toBe(false);
    expect(up?.dataset.meta.year).toBe(2026);
    expect(up?.dataset.drop?.artists.length).toBeGreaterThan(0);
    // judged on the rebuilt data now (this short history is partial for drop), not "upload again"
    const fresh = evaluatePool(up!.dataset).filter((e) => (NEW_CARDS as readonly string[]).includes(e.id));
    expect(fresh.every((e) => e.reason !== "new.needsFile")).toBe(true);
    expect(fresh.find((e) => e.id === "drop")?.reason).toBe("drop.partial");
    expect(dispose).toHaveBeenCalled();
  });

  it("a result saved between the two batches (batch 2 fields missing) is rebuilt too", async () => {
    const store = createExtractStore(createMemoryStore());
    const { dataset } = await new TakeoutEngine(store).parse([multiZip()]);
    for (const field of ["first_track", "top_guest", "year_long_track", "long_forms", "searched"] as const) {
      const one = { ...dataset };
      delete one[field];
      expect(lacksNewCardData(one), field).toBe(true);
    }
    expect(lacksNewCardData(dataset)).toBe(false);
    const up = (await upgradeSavedResult(saved(batch1Dataset(dataset)), () => new TakeoutEngine(store))) as Rebuilt | null;
    expect(up?.dataset.year_long_track).toBeTruthy();
    expect(up?.dataset.long_forms).toBeDefined();
    expect(up?.dataset.searched).toBeDefined();
    expect(up?.dataset.top_guest).toBeDefined();
    expect(up?.dataset.first_track).toBeDefined();
    expect(evaluatePool(up!.dataset).every((e) => e.reason !== "new.needsFile")).toBe(true);
  });

  it("keeps the saved year, not the stored summary year", async () => {
    const store = createExtractStore(createMemoryStore());
    const { dataset } = await new TakeoutEngine(store).parse([multiZip()]);
    const y2025 = (await new TakeoutEngine(store).setYear(2025, { includeRegularYt: true })).dataset;
    expect(y2025.meta.year).toBe(2025);
    const up = (await upgradeSavedResult(saved(oldDataset(dataset)), () => new TakeoutEngine(store))) as Rebuilt | null;
    expect(up?.dataset.meta.year).toBe(2026);
  });

  it("without a stored extraction: unavailable for good, the new cards stay without data", async () => {
    const store = createExtractStore(createMemoryStore());
    const { dataset } = await new TakeoutEngine(createExtractStore(createMemoryStore())).parse([multiZip()]);
    const engine = new TakeoutEngine(store);
    const setYear = vi.spyOn(engine, "setYear");
    expect(await upgradeSavedResult(saved(oldDataset(dataset)), () => engine)).toBe("unavailable");
    expect(setYear).not.toHaveBeenCalled();
  });

  it("the saved year no longer in the stored extraction: unavailable", async () => {
    const store = createExtractStore(createMemoryStore());
    const { dataset } = await new TakeoutEngine(store).parse([multiZip()]);
    const old = oldDataset(dataset);
    const up = await upgradeSavedResult(saved({ ...old, meta: { ...old.meta, year: 2011 } }), () => new TakeoutEngine(store));
    expect(up).toBe("unavailable");
  });

  it("names the extraction it was built from, and never rebuilds from another upload's extraction", async () => {
    const store = createExtractStore(createMemoryStore());
    const { dataset } = await new TakeoutEngine(store).parse([multiZip()]);
    const stored = await store.loadExtract();
    expect(dataset.meta.extract_id).toBe(stored!.createdAt);
    const old = oldDataset(dataset);
    const other = new TakeoutEngine(store);
    const setYear = vi.spyOn(other, "setYear");
    expect(await upgradeSavedResult(saved({ ...old, meta: { ...old.meta, year: 2025, extract_id: "another upload" } }), () => other)).toBe("unavailable");
    // rejected before anything is rebuilt: the other upload's stored extraction keeps its year
    expect(setYear).not.toHaveBeenCalled();
    expect((await store.loadExtract())!.summaryYear).toBe(stored!.summaryYear);
    // saved before the link existed: rebuilt as before
    const { extract_id: _drop, ...unlinked } = old.meta;
    const up = await upgradeSavedResult(saved({ ...old, meta: unlinked }), () => new TakeoutEngine(store));
    expect(up && up !== "unavailable" && up.dataset.meta.extract_id).toBe(stored!.createdAt);
  });

  it("no worker here: null", async () => {
    const { dataset } = await new TakeoutEngine(createExtractStore(createMemoryStore())).parse([multiZip()]);
    expect(await upgradeSavedResult(saved(oldDataset(dataset)), () => null)).toBeNull();
  });

  it("a dataset that already has the new fields is left alone", async () => {
    const { dataset } = await new TakeoutEngine(createExtractStore(createMemoryStore())).parse([multiZip()]);
    const open = vi.fn();
    expect(await upgradeSavedResult(saved(dataset), open)).toBeNull();
    expect(open).not.toHaveBeenCalled();
  });

  it("a failing rebuild gives null and closes the session", async () => {
    const { dataset } = await new TakeoutEngine(createExtractStore(createMemoryStore())).parse([multiZip()]);
    const dispose = vi.fn();
    const session = {
      choices: async () => ({ year: 2026, years: [{ year: 2026, plays: 200 }], channels: [], extractId: dataset.meta.extract_id }),
      setYear: async () => {
        throw new Error("worker gone");
      },
      dispose,
    };
    expect(await upgradeSavedResult(saved(oldDataset(dataset)), () => session as never)).toBeNull();
    expect(dispose).toHaveBeenCalled();
  });
});

describe("remembering a saved result that cannot be rebuilt", () => {
  const ls = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };
  const ds = (generated_at: string) => ({ meta: { year: 2026, generated_at, source: "", date_range: [] } }) as unknown as WrappedDataset;

  it("skips the same saved dataset on the next load, but not a newer one", () => {
    const marks = createUpgradeMarks(ls());
    expect(marks.skip(ds("2026-12-01T10:00:00"))).toBe(false);
    marks.markUnavailable(ds("2026-12-01T10:00:00"));
    expect(marks.skip(ds("2026-12-01T10:00:00"))).toBe(true);
    expect(marks.skip(ds("2026-12-02T10:00:00"))).toBe(false);
  });

  it("works without storage (private mode): never skips", () => {
    const marks = createUpgradeMarks(null);
    marks.markUnavailable(ds("x"));
    expect(marks.skip(ds("x"))).toBe(false);
  });
});
