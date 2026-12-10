import { describe, expect, it } from "vitest";
import { asFile, makeHtml, makeZip, multiYearHistory as history, MULTI_YEAR, musicDays as days, suspectVideo as suspect, type FixturePlay } from "../__fixtures__/synthetic";
import { TakeoutEngine } from "../takeout/engine";
import { suspectChannels, yearChoices } from "./choices";
import { withSummaryYear } from "./extract";
import { createExtractStore, createMemoryStore } from "./store";
import type { ExtractResult } from "./types";

async function parsed(plays = history()): Promise<{ result: ExtractResult; store: ReturnType<typeof createExtractStore> }> {
  const store = createExtractStore(createMemoryStore());
  const file = asFile(makeZip({ "Takeout/YouTube/history/watch-history.html": makeHtml(plays) }), "t.zip");
  await new TakeoutEngine(store).parse([file]);
  return { result: (await store.loadExtract())!, store };
}

describe("yearChoices", () => {
  it("lists the years with enough plays, newest first", async () => {
    const { result } = await parsed();
    const years = yearChoices(result);
    expect(years.map((y) => y.year)).toEqual([2026, 2025]);
    expect(years[0].plays).toBeGreaterThanOrEqual(200);
    expect(years[1].plays).toBeGreaterThanOrEqual(120);
  });
});

describe("withSummaryYear", () => {
  it("recomputes the year-bound parts for another year and keeps the rest", async () => {
    const { result } = await parsed();
    expect(result.summaryYear).toBe(2026);
    const r = withSummaryYear(result, 2025);
    expect(r.summaryYear).toBe(2025);
    expect(r.createdAt).toBe(result.createdAt);
    expect(r.events.t).toEqual(result.events.t);
    expect(r.exclusions).toEqual(result.exclusions);
    expect(r.report.counts.plays).toBeGreaterThanOrEqual(120);
    expect(r.report.counts.plays).toBeLessThan(result.report.counts.plays);
    const queued = (x: ExtractResult) => x.enrichQueue.map((c) => c.name).sort();
    expect(queued(result)).toEqual(expect.arrayContaining(MULTI_YEAR.recent));
    expect(queued(result)).not.toEqual(expect.arrayContaining(MULTI_YEAR.older));
    expect(queued(r)).toEqual(expect.arrayContaining(MULTI_YEAR.older));
    expect(queued(r)).not.toEqual(expect.arrayContaining(MULTI_YEAR.recent));
    // and back again gives the original
    expect(withSummaryYear(r, 2026).enrichQueue).toEqual(result.enrichQueue);
  });
});

describe("suspectChannels", () => {
  it("lists regular-YouTube channels found by rules 4-5 with their plays in the year, most played first", async () => {
    const { result } = await parsed();
    const ch = suspectChannels(result, 2026);
    expect(ch.map((c) => c.name)).toEqual(["Chill Corner", "Bass Vault"]);
    expect(ch.map((c) => c.plays)).toEqual([12, 7]);
    expect(ch.every((c) => c.id && !c.excluded)).toBe(true);
    // no Topic channel and nothing from YouTube Music
    expect(ch.some((c) => /Topic$/.test(c.name))).toBe(false);
    expect(suspectChannels(result, 2025).map((c) => [c.name, c.plays])).toEqual([["Chill Corner", 5]]);
  });

  it("marks excluded channels and keeps them listed so they can be restored", async () => {
    const { result } = await parsed();
    const id = suspectChannels(result, 2026).find((c) => c.name === "Bass Vault")!.id;
    const r = { ...result, exclusions: { channels: [id] } };
    expect(suspectChannels(r, 2026).find((c) => c.id === id)?.excluded).toBe(true);
    // an excluded channel with no plays in the year is still listed
    expect(suspectChannels(r, 2025).find((c) => c.id === id)).toMatchObject({ excluded: true, plays: 0 });
  });

  it("shows at most 20", async () => {
    const many: FixturePlay[] = [...days(new Date(2026, 0, 10), 40, 5, MULTI_YEAR.recent)];
    for (let c = 0; c < 25; c++) many.push(...suspect(new Date(2026, 1, 1 + c), 1, `Channel ${c}`, `chan${String(c).padStart(7, "0")}`));
    const { result } = await parsed(many);
    expect(suspectChannels(result, 2026)).toHaveLength(20);
  });
});
