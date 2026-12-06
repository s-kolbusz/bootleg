import { describe, expect, it } from "vitest";
import { asFile, fmt, makeDays, makeHtml, makeZip } from "../__fixtures__/synthetic";
import { createExtractStore, createMemoryStore } from "../extract/store";
import { TakeoutError } from "./errors";
import { TakeoutEngine } from "./engine";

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

describe("TakeoutEngine network", () => {
  it("never calls oEmbed unless a fetcher was given (no consent switch for it yet)", async () => {
    const calls: string[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (u: string) => {
      calls.push(String(u));
      return new Response("{}", { status: 404 });
    }) as typeof fetch;
    try {
      const csv = "Identyfikator filmu,Sygnatura czasowa utworzenia filmu z playlisty\nzzzzzzzzzzz,2026-02-01T10:00:00+00:00\n";
      const zip = makeZip({
        "Takeout/YouTube/history/watch-history.html": makeHtml(makeDays(new Date(2026, 0, 10), 40, 5, fmt.en)),
        "Takeout/YouTube/playlists/chill-videos.csv": csv,
      });
      const engine = new TakeoutEngine(createExtractStore(createMemoryStore()));
      await engine.parse([asFile(zip, "t.zip")]);
      await engine.completeSaved();
      expect(calls).toEqual([]);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
