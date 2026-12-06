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

describe("TakeoutEngine background titles (oEmbed)", () => {
  const zipWithSaved = () =>
    asFile(
      makeZip({
        "Takeout/YouTube/history/watch-history.html": makeHtml(makeDays(new Date(2026, 0, 10), 40, 5, fmt.en)),
        "Takeout/YouTube/playlists/chill-videos.csv": "Identyfikator filmu,Sygnatura czasowa utworzenia filmu z playlisty\nzzzzzzzzzzz,2026-02-01T10:00:00+00:00\n",
      }),
      "t.zip"
    );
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
