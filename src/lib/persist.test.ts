import { describe, expect, it } from "vitest";
import { syntheticDataset } from "./__fixtures__/dataset";
import { createMemoryStore } from "./extract/store";
import { createResultStore } from "./persist";

describe("card overrides in the saved result", () => {
  it("survive every dataset rebuild (year, regular YouTube, channels, enrichment)", async () => {
    const store = createResultStore(createMemoryStore());
    const d2026 = syntheticDataset(2026);
    await store.saveRebuild({ dataset: d2026, regularYtPlays: 10, includeRegularYt: true });
    await store.saveOverrides({ include: ["eras"], exclude: ["minutes"] });

    // year change, then the regular-YouTube toggle, then an enrichment update: all go through saveRebuild
    const d2025 = syntheticDataset(2025);
    await store.saveRebuild({ dataset: d2025, regularYtPlays: 10, includeRegularYt: true });
    await store.saveRebuild({ dataset: d2025, regularYtPlays: 10, includeRegularYt: false });
    await store.saveRebuild({ dataset: { ...d2025, meta: { ...d2025.meta, generated_at: "later" } }, regularYtPlays: 10, includeRegularYt: false });

    const saved = await store.load();
    expect(saved?.dataset.meta.year).toBe(2025);
    expect(saved?.dataset.meta.generated_at).toBe("later");
    expect(saved?.includeRegularYt).toBe(false);
    expect(saved?.card_overrides).toEqual({ include: ["eras"], exclude: ["minutes"] });
  });

  it("keep the dataset when only the overrides change", async () => {
    const store = createResultStore(createMemoryStore());
    const ds = syntheticDataset(2026);
    await store.saveRebuild({ dataset: ds, regularYtPlays: 3, includeRegularYt: false });
    await store.saveOverrides({ include: [], exclude: ["cities"] });
    const saved = await store.load();
    expect(saved?.dataset.meta.year).toBe(2026);
    expect(saved?.regularYtPlays).toBe(3);
    expect(saved?.includeRegularYt).toBe(false);
    expect(saved?.card_overrides).toEqual({ include: [], exclude: ["cities"] });
  });

  it("are not saved when there is no result yet, and an old result loads without them", async () => {
    const store = createResultStore(createMemoryStore());
    await store.saveOverrides({ include: ["eras"], exclude: [] });
    expect(await store.load()).toBeNull();
    await store.saveRebuild({ dataset: syntheticDataset(2026), regularYtPlays: 0, includeRegularYt: true });
    expect((await store.load())?.card_overrides).toBeUndefined();
  });

  it("are dropped by a new file upload, which may be someone else's or a newer export", async () => {
    const store = createResultStore(createMemoryStore());
    await store.saveRebuild({ dataset: syntheticDataset(2026), regularYtPlays: 0, includeRegularYt: true });
    await store.saveOverrides({ include: ["eras"], exclude: ["minutes"] });
    await store.saveUpload({ dataset: syntheticDataset(2026), regularYtPlays: 5, includeRegularYt: true });
    const saved = await store.load();
    expect(saved?.regularYtPlays).toBe(5);
    expect(saved?.card_overrides).toBeUndefined();
  });

  it("keep the order of concurrent writes (no lost update)", async () => {
    const store = createResultStore(createMemoryStore());
    const ds = syntheticDataset(2026);
    await store.saveRebuild({ dataset: ds, regularYtPlays: 0, includeRegularYt: true });
    await Promise.all([
      store.saveOverrides({ include: [], exclude: ["eras"] }),
      store.saveRebuild({ dataset: syntheticDataset(2025), regularYtPlays: 0, includeRegularYt: true }),
    ]);
    const saved = await store.load();
    expect(saved?.dataset.meta.year).toBe(2025);
    expect(saved?.card_overrides).toEqual({ include: [], exclude: ["eras"] });
  });
});
