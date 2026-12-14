import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import type { ArtistInfo, ArtistItem, EnrichApi, TrackItem } from "../src/lib/enrich/api";
import { makeResult } from "../src/lib/enrich/__fixtures__/result";
import { emptySnapshot } from "../src/lib/enrich/snapshot";
import { longformsLoops, measures, runCli, seedItems } from "./enrich";

const dir = mkdtempSync(join(tmpdir(), "bootleg-enrich-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Every artist known: genres for all, a city for even ones, approximate for the first. */
function fakeApi(log: { artists: number[]; videos: number[]; tracks: number[] } = { artists: [], videos: [], tracks: [] }): EnrichApi {
  let n = 0;
  const info = (a: ArtistItem): ArtistInfo => {
    const i = n++;
    return {
      key: a.key, name: a.name, image: `https://img/${i}.jpg`, fans: 1, status: "ok",
      microgenres: [{ id: `g${i % 7}`, pl: `g${i % 7}`, en: `g${i % 7}`, weight: 1 }],
      scene: null, city: i % 2 === 0 ? "warsaw" : null, approximate: i === 0,
    };
  };
  return {
    // a pool of decoys: the client never sends a real item without one
    known: async () => ({
      taxonomyVersion: "v1", parts: 1, channels: [],
      artists: Array.from({ length: 100 }, (_, i) => `decoy ${i}`),
      videos: Array.from({ length: 1000 }, (_, i) => `D${String(i).padStart(10, "0")}`),
      tracks: Array.from({ length: 200 }, (_, i) => `decoy ${i}|song ${i}`),
    }),
    artists: async (items) => (log.artists.push(items.length), { taxonomyVersion: "v1", done: items.map(info), pending: [], limit: null }),
    tracks: async (items: TrackItem[]) => (log.tracks.push(items.length), {
      done: items.map((t) => ({ artistKey: t.artistKey, title: t.title, album: null, cover: `https://cover/${t.title}.jpg`, durationSec: 200, year: 2020, guests: [], status: "ok" as const })),
      pending: [], limit: null,
    }),
    videos: async (ids) => (log.videos.push(ids.length), { durations: Object.fromEntries(ids.map((id) => [id, { sec: 200, source: "youtube" as const }])), pending: [], limit: null }),
  };
}

const golden = { overview: { listened_minutes: 1000 }, microgenres: [{ id: "a", plays: 12 }, { id: "b", plays: 3 }], sound_cities: [{ id: "warsaw", name_pl: "Warszawa", share_pct: 76.7 }], top_artists: [{ name: "X" }], top_tracks: [{ title: "Y", artist: "X" }] };

describe("pnpm enrich report", () => {
  it("compares the golden minutes with regular plays plus long forms, which the golden counted together", async () => {
    const result = await makeResult(20);
    result.report.minutes = { ...result.report.minutes, main: 900, longForm: 80 };
    const { rows } = measures({ taxonomyVersion: "v1", artists: {}, tracks: {}, result }, golden);
    const row = (n: string) => rows.find((r) => r.name === n)!;
    expect(row("Minuty z długimi formami")).toMatchObject({ value: 980, golden: 1000 });
    expect(row("Minuty z długimi formami").note).toBeUndefined();
    expect(row("Minuty").value).toBe(900);
    expect(row("Minuty").golden).toBeUndefined();
    expect(row("Minuty").note).toBeUndefined();
  });

  it("writes the measures next to the golden values, top50-media.csv and longforms-loops.csv", async () => {
    const result = await makeResult(60);
    const res = join(dir, "wynik.json");
    const gold = join(dir, "wzorzec.json");
    writeFileSync(res, JSON.stringify(result));
    writeFileSync(gold, JSON.stringify(golden));
    const out = join(dir, "raport.md");
    await runCli(["report", res, "--api", "http://x", "--golden", gold, "--out", out], { api: fakeApi(), sleep: async () => {}, snapshot: async () => emptySnapshot() });

    const md = readFileSync(out, "utf8").toLowerCase();
    for (const row of ["odsłuchy z gatunkiem", "w tym przybliżony", "odsłuchy z miastem", "mikrogatunki ≥10 odsłuchów", "minuty", "różnica", "czas przebiegu", "top 5"]) expect(md, row).toContain(row);

    const csv = readFileSync(join(dir, "top50-media.csv"), "utf8").trim().split("\n");
    expect(csv[0]).toBe("rodzaj,pozycja,wykonawca,tytuł,adres,źródło,ok");
    expect(csv.length - 1).toBe(100);
    expect(csv.filter((l) => l.startsWith("wykonawca,")).length).toBe(50);
    expect(csv.filter((l) => l.startsWith("utwór,")).length).toBe(50);
    expect(JSON.parse(readFileSync(join(dir, "raport.json"), "utf8")).measures["Odsłuchy z gatunkiem (%)"]).toBe(100);
  });

  it("--compare marks a measure that moved by more than 3%", async () => {
    const result = await makeResult(12);
    const res = join(dir, "w2.json");
    writeFileSync(res, JSON.stringify(result));
    const other = join(dir, "inny.json");
    const out = join(dir, "r2.md");
    await runCli(["report", res, "--api", "http://x", "--out", out], { api: fakeApi(), sleep: async () => {}, snapshot: async () => emptySnapshot() });
    const measures = JSON.parse(readFileSync(join(dir, "r2.json"), "utf8")).measures as Record<string, number>;
    const moved = { ...measures, "Odsłuchy roku": measures["Odsłuchy roku"] * 1.05 };
    writeFileSync(other, JSON.stringify({ measures: moved }));
    await runCli(["report", res, "--api", "http://x", "--out", out, "--compare", other], { api: fakeApi(), sleep: async () => {}, snapshot: async () => emptySnapshot() });
    const lines = readFileSync(out, "utf8").split("\n");
    expect(lines[0]).toBeDefined();
    expect(lines.find((l) => l.startsWith("| Odsłuchy roku "))).toContain("poza ±3%");
    expect(lines.find((l) => l.startsWith("| Minuty "))).not.toContain("poza ±3%");
  });
});

describe("longformsLoops", () => {
  it("lists every long form and exactly 20 loops, or all loops when fewer", async () => {
    const r = await makeResult(12);
    r.events.kind = r.events.kind.map((k, i) => (i < 3 ? "long" : i < 33 ? "loop" : k));
    const rows = longformsLoops(r, () => 0.5);
    expect(rows.filter((x) => x.rodzaj === "długa forma").length).toBe(3);
    expect(rows.filter((x) => x.rodzaj === "pętla").length).toBe(20);
    for (const x of rows) expect(x.data).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d$/);
    r.events.kind = r.events.kind.map((k, i) => (i >= 10 && i < 33 ? "play" : k));
    expect(longformsLoops(r, () => 0.5).filter((x) => x.rodzaj === "pętla").length).toBe(7);
  });
});

describe("pnpm enrich seed", () => {
  it("sends the result's artists plus the hand-listed ones, every video and the top tracks, in batches of 1 000", async () => {
    const r = await makeResult(12);
    const items = seedItems(r);
    expect(items.artists.length).toBeGreaterThan(12); // + hand-listed artists
    expect(items.artists.some((a) => a.name === "Malik Montana")).toBe(true);
    expect(new Set(items.artists.map((a) => a.key)).size).toBe(items.artists.length);
    expect(items.videos.length).toBe(36);
    const res = join(dir, "seed.json");
    writeFileSync(res, JSON.stringify(r));
    const log = { artists: [] as number[], videos: [] as number[], tracks: [] as number[] };
    const lines: string[] = [];
    await runCli(["seed", res, "--api", "http://x"], { api: fakeApi(log), log: (s) => lines.push(s) });
    expect(log.artists.reduce((a, b) => a + b, 0)).toBe(items.artists.length);
    expect(Math.max(...log.artists)).toBeLessThanOrEqual(1000);
    expect(log.videos).toEqual([36]);
    expect(lines.join("\n")).toMatch(/kolejk/i);
  });
});
