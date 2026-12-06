import { describe, expect, it } from "vitest";
import type { RawBlock } from "../takeout/history";
import { extract } from "./extract";
import { toPlayEvents } from "./adapter";
import { createMemoryStore, createExtractStore } from "./store";

const Z = "Europe/Warsaw";
const PL = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];
const p2 = (n: number) => String(n).padStart(2, "0");
const cet = (utc: number) => {
  const d = new Date(utc + 3600_000);
  return `${d.getUTCDate()} ${PL[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} CET`;
};
const b = (at: number, id: string, title: string, channel: string, app: "ytm" | "yt" = "ytm"): RawBlock => ({
  sourceApp: app === "ytm" ? "YouTube Music" : "YouTube",
  title,
  artistRaw: channel,
  url: `https://www.youtube.com/watch?v=${id}`,
  timeRaw: cet(at),
  isAd: false,
  channelUrl: `https://www.youtube.com/channel/UC${channel.replace(/\W/g, "")}`,
  tzLabel: "CET",
  timeIsUtc: false,
});
const JUL = Date.UTC(2026, 6, 1, 22, 30); // 00:30 in Warsaw (summer), 23:30 wall clock in CET
const DEC25 = Date.UTC(2025, 11, 30, 20);

async function sample() {
  const blocks = [
    b(DEC25, "aaaaaaaaaaa", "Old Song", "Zalia - Topic"),
    b(DEC25 + 200_000, "aaaaaaaaaaa", "Old Song", "Zalia - Topic"),
    b(JUL, "bbbbbbbbbbb", "Noc", "Zalia - Topic"),
    b(JUL + 20_000, "ccccccccccc", "Kapsel", "Kizo - Topic"),
    b(JUL + 220_000, "ddddddddddd", "Gespenst", "Paula Hartmann - Topic", "yt"),
    b(JUL + 420_000, "eeeeeeeeeee", "Some Track", "Release - Topic"),
    b(JUL + 620_000, "fffffffffff", "Noc", "Zalia - Topic"),
  ];
  return extract({ watch: [{ label: "h", kind: "html", blocks }], searches: [], library: null, playlists: [], playlistIndex: null }, { deviceZone: Z, summaryYear: 2026 });
}

describe("toPlayEvents", () => {
  it("music entries with an artist, local wall clock, gap to the next music entry", async () => {
    const r = await sample();
    const ev = toPlayEvents(r, 2026, { includeRegularYt: true });
    expect(ev.map((e) => e.videoId)).toEqual(["bbbbbbbbbbb", "ccccccccccc", "ddddddddddd", "fffffffffff"]);
    expect(ev[0]).toMatchObject({ timestamp: "2026-07-02T00:30:00", day: "2026-07-02", month: "2026-07", hour: 0, year: 2026, title: "Noc", artist: "Zalia", source: "ytm", gapSec: 20 });
    expect(ev[0].weekday).toBe(3); // Thursday
    expect(ev[2]).toMatchObject({ source: "yt_music", artist: "Paula Hartmann" });
    // the compilation entry has no artist, so the next gap reaches the following Zalia entry
    expect(ev[2].gapSec).toBe(400);
    expect(ev[3].gapSec).toBeNull();
  });

  it("another year without re-extracting; null year gives every year", async () => {
    const r = await sample();
    expect(toPlayEvents(r, 2025, { includeRegularYt: true }).map((e) => e.title)).toEqual(["Old Song", "Old Song"]);
    expect(toPlayEvents(r, null, { includeRegularYt: true })).toHaveLength(6);
  });

  it("the switch drops rules 2-5; excluded channels disappear", async () => {
    const r = await sample();
    expect(toPlayEvents(r, 2026, { includeRegularYt: false }).map((e) => e.videoId)).not.toContain("ddddddddddd");
    const kizo = r.channels.findIndex((c) => c.name === "Kizo - Topic");
    const ex = { ...r, exclusions: { channels: [r.channels[kizo].id] } };
    expect(toPlayEvents(ex, 2026, { includeRegularYt: true }).map((e) => e.videoId)).not.toContain("ccccccccccc");
  });
});

describe("store", () => {
  it("save then load gives an equal object; exclusions persist; clear removes it", async () => {
    const r = await sample();
    const store = createExtractStore(createMemoryStore());
    await store.saveExtract(r);
    expect(await store.loadExtract()).toEqual(r);
    await store.setExclusions(["UCKizoTopic"]);
    expect((await store.loadExtract())!.exclusions.channels).toEqual(["UCKizoTopic"]);
    await store.clearExtract();
    expect(await store.loadExtract()).toBeNull();
  });

  it("another schema version loads as null", async () => {
    const r = await sample();
    const kv = createMemoryStore();
    const store = createExtractStore(kv);
    await store.saveExtract({ ...r, schemaVersion: 2 as unknown as 1 });
    expect(await store.loadExtract()).toBeNull();
  });
});
