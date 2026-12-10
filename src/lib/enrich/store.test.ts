import { describe, expect, it } from "vitest";
import { createMemoryStore } from "../extract/store";
import { clearEnrichment, loadEnrichment, loadProgress, saveEnrichment, saveProgress } from "./store";

describe("clearEnrichment", () => {
  it("deletes the progress and the saved enrichment (\"delete my data\")", async () => {
    const kv = createMemoryStore();
    const p = await loadProgress(kv, "t1");
    p.durations.abc = { sec: 1, source: "youtube" };
    await saveProgress(kv, p);
    await saveEnrichment(kv, "t1", { taxonomyVersion: "v", complete: false, artists: {}, tracks: {} });
    await clearEnrichment(kv);
    expect(await loadEnrichment(kv, "t1")).toBeNull();
    expect((await loadProgress(kv, "t1")).durations).toEqual({});
  });
});
