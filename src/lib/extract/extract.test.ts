import { afterEach, describe, expect, it, vi } from "vitest";
import type { RawBlock, RawSearch } from "../takeout/history";
import type { CsvFile, IngestTakeoutResult } from "../takeout/ingest";
import { completeSaved, extract, retime } from "./extract";
import type { ExtractResult } from "./types";

const Z = "Europe/Warsaw";
const PL = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];
const p2 = (n: number) => String(n).padStart(2, "0");
const cet = (utc: number) => {
  const d = new Date(utc + 3600_000);
  return `${d.getUTCDate()} ${PL[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} CET`;
};
const T0 = Date.UTC(2026, 2, 2, 17, 0, 0);
const DAY = 86_400_000;
const S = 1000;

interface Ev {
  at: number;
  id: string;
  title: string;
  channel: string;
  app?: "ytm" | "yt";
}
const block = (e: Ev): RawBlock => ({
  sourceApp: (e.app ?? "ytm") === "ytm" ? "YouTube Music" : "YouTube",
  title: e.title,
  artistRaw: e.channel,
  url: `https://music.youtube.com/watch?v=${e.id}`,
  timeRaw: cet(e.at),
  isAd: false,
  channelUrl: e.channel ? `https://www.youtube.com/channel/UC${e.channel.replace(/\W/g, "").slice(0, 20)}` : "",
  tzLabel: "CET",
  timeIsUtc: false,
});
const ingested = (evs: Ev[], extra: Partial<IngestTakeoutResult> = {}): IngestTakeoutResult => ({
  watch: [{ label: "takeout.zip › historia oglądania.html", kind: "html", blocks: evs.map(block) }],
  searches: [],
  library: null,
  playlists: [],
  playlistIndex: null,
  ...extra,
});

const ARTISTS = [
  { name: "Zalia", songs: ["tylko kochaj mnie", "Bez Ciebie", "Noc"] },
  { name: "Fred again..", songs: ["Talk of the Town", "Delilah", "Jungle"] },
  { name: "Kizo", songs: ["Kapsel", "Oczy", "Mały"] },
];
const vid = (a: number, s: number) => `v${a}${s}${"x".repeat(8)}`;

/** 20 days, 9 YT Music plays a day, 200 s apart: 180 plays in March 2026. */
function baseDays(days = 20): Ev[] {
  const out: Ev[] = [];
  for (let d = 0; d < days; d++) {
    for (let i = 0; i < 9; i++) {
      const a = i % 3;
      const s = Math.floor(i / 3);
      out.push({ at: T0 + d * DAY + i * 200 * S, id: vid(a, s), title: ARTISTS[a].songs[s], channel: `${ARTISTS[a].name} - Topic` });
    }
  }
  return out;
}

function fullTakeout(): IngestTakeoutResult {
  const evs = baseDays();
  // a compilation entry without an artist
  evs.push({ at: T0 + 9 * 200 * S, id: "release0001", title: "Some Track", channel: "Release - Topic" });
  // a background video 100 s into a track on day 1
  evs.push({ at: T0 + DAY + 100 * S, id: "cooking0001", title: "Pierogi", channel: "Chef", app: "yt" });
  // a loop: known 180 s track, next entry 721 s later (day 2, after the day's plays)
  const loopAt = T0 + 2 * DAY + 9 * 200 * S;
  evs.push({ at: loopAt, id: "loopvid0001", title: "Delilah (Extended Mix)", channel: "Fred again.. - Topic" });
  evs.push({ at: loopAt + 721 * S, id: vid(2, 0), title: "Kapsel", channel: "Kizo - Topic" });
  evs.sort((a, b) => a.at - b.at);

  const searches: RawSearch[] = [
    { query: "fred again", timeRaw: cet(T0 + 3 * DAY + 60 * S), tzLabel: "CET", timeIsUtc: false },
    { query: "pierogi ruskie", timeRaw: cet(T0 + 3 * DAY), tzLabel: "CET", timeIsUtc: false },
  ];
  const H = ["Identyfikator filmu", "Sygnatura czasowa utworzenia filmu z playlisty"];
  const iso = (ms: number) => new Date(ms).toISOString().replace(".000Z", "+00:00");
  const bulk: CsvFile = { name: "Party-filmy.csv", rows: [H, ...Array.from({ length: 12 }, (_, i) => [`bulk${String(i).padStart(7, "0")}`, iso(T0 + i * 2 * S)])] };
  const single: CsvFile = { name: "chill-filmy.csv", rows: [H, [vid(0, 0), iso(T0 - DAY)]] };
  const library: CsvFile = {
    name: "music library songs.csv",
    rows: [
      ["Identyfikator filmu", "Song Title", "Album Title", "Artist Name 1"],
      [vid(0, 0), "tylko kochaj mnie", "Album Z", "Zalia"],
    ],
  };
  return ingested(evs, { searches, playlists: [bulk, single], library });
}

const run = (ing: IngestTakeoutResult, o: Partial<Parameters<typeof extract>[1]> = {}) => extract(ing, { deviceZone: Z, ...o });
const artistIdx = (r: ExtractResult, name: string) => r.artists.findIndex((a) => a.name === name);

afterEach(() => vi.restoreAllMocks());

describe("extract", () => {
  it("assembles a full result from a synthetic Takeout", async () => {
    const stages: string[] = [];
    const r = await run(fullTakeout(), { onProgress: (s) => (stages.includes(s) ? null : stages.push(s)) });
    expect(stages).toEqual(["music", "artists", "timing", "saved", "searches"]);

    // every column has one row per music entry
    const n = r.events.t.length;
    expect(n).toBe(180 + 1 + 2);
    for (const col of Object.values(r.events)) expect(col).toHaveLength(n);
    expect(r.otherT).toEqual([T0 + DAY + 100 * S]);

    // indices point to the right artist and recording
    const z = artistIdx(r, "Zalia");
    const i = r.events.videoId.indexOf(vid(0, 0));
    expect(r.events.artist[i]).toBe(z);
    expect(r.recordings[r.events.recording[i]]).toMatchObject({ title: "tylko kochaj mnie", artist: z, inLibrary: true, album: "Album Z" });
    expect(r.artists[z]).toMatchObject({ key: "zalia", collective: false, firstSeen: T0 });
    expect(r.channels[r.events.channel[i]].name).toBe("Zalia - Topic");

    // report
    expect(r.summaryYear).toBe(2026);
    expect(r.report.tooLittleMusic).toBe(false);
    expect(r.report.skipped).toEqual({ ads: 0, noVideoId: 0, badDate: 0 });
    expect(r.report.musicByRule).toEqual({ 1: 183, 2: 0, 3: 0, 4: 0, 5: 0 });
    expect(r.report.musicByChannel[0].entries).toBeGreaterThanOrEqual(60);
    expect(r.report.mergedExports).toEqual({ files: 1, exactDuplicates: 0, nearPairs: 0, titlesRestored: 0 });
    expect(r.report.counts.noArtist).toBe(1);
    expect(r.report.counts.background).toBe(1);
    expect(r.report.counts.sessions).toBe(20);
    expect(r.report.videoAudioJoined).toBe(0);
    expect(r.monthsWithData).toEqual({ 2026: 1 });
    expect(r.historyStart).toBe(new Date(T0).toISOString());
    expect(r.timezone).toEqual({ label: "CET", offsetMin: 60, deviceZone: Z, assumed: false });
    expect(r.sources.map((s) => s.role)).toEqual(["watch", "search", "library", "playlist", "playlist"]);

    // confirmed search only; the unmatched query left nothing
    expect(r.searches).toEqual([{ artist: artistIdx(r, "Fred again.."), t: T0 + 3 * DAY + 60 * S }]);
    // saved: bulk import, one already played
    expect(r.saved.filter((s) => s.bulk)).toHaveLength(12);
    expect(r.saved.find((s) => s.videoId === vid(0, 0))).toMatchObject({ played: true, artist: z });
    // songs group recordings by song key
    expect(r.songs.flatMap((s) => s.recordings).sort((a, b) => a - b)).toEqual(r.recordings.map((_, k) => k));
    // the queue: 3 artists with 2+ plays, no counts
    expect(r.enrichQueue.map((c) => c.name).sort()).toEqual(["Fred again..", "Kizo", "Zalia"]);
    expect(r.schemaVersion).toBe(1);
  });

  it("a known length makes a loop", async () => {
    const r = await run(fullTakeout(), { knownDurations: new Map([["loopvid0001", { sec: 180, source: "youtube" }]]) });
    const i = r.events.videoId.indexOf("loopvid0001");
    expect(r.events.kind[i]).toBe("loop");
    expect(r.events.loopCount[i]).toBe(4);
    expect(r.report.counts.loops).toBe(1);
    expect(r.report.minutes.loopKnown).toBe(9);
  });

  it("without playlists, library and searches: empty saved and searches, intent from returns", async () => {
    const r = await run(ingested(baseDays()));
    expect(r.saved).toEqual([]);
    expect(r.searches).toEqual([]);
    // 20 days of plays: 0.5 x (1 - 1/20)
    expect(r.artists[artistIdx(r, "Zalia")].intent).toBeCloseTo(0.475, 5);
  });

  it("under 50 plays in the year: a full result flagged tooLittleMusic", async () => {
    const evs = baseDays(6).slice(0, 49);
    const r = await run(ingested(evs));
    expect(r.report.tooLittleMusic).toBe(true);
    expect(r.events.t).toHaveLength(49);
  });

  it("works offline: no network without known channels and oEmbed", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    await run(fullTakeout());
    expect(spy).not.toHaveBeenCalled();
  });

  it("the same export given twice equals one, except the merge report", async () => {
    const one = await run(fullTakeout());
    const t = fullTakeout();
    const two = await run({ ...t, watch: [t.watch[0], { ...t.watch[0], label: "second.zip" }] });
    const strip = (r: ExtractResult) => ({ ...r, createdAt: "", sources: r.sources.filter((s) => s.role !== "watch"), report: { ...r.report, mergedExports: null } });
    expect(strip(two)).toEqual(strip(one));
    expect(two.report.mergedExports.exactDuplicates).toBe(one.events.t.length + one.otherT.length);
  });

  it("a music video joins the Topic audio of the same song", async () => {
    const evs = baseDays();
    evs.push({ at: T0 + 5 * DAY + 2000 * S, id: "zaliaclip01", title: "Zalia - Noc (Official Video)", channel: "Zalia", app: "yt" });
    const r = await run(ingested(evs));
    const i = r.events.videoId.indexOf("zaliaclip01");
    expect(r.events.rule[i]).toBe(4);
    const rec = r.recordings[r.events.recording[i]];
    expect(rec.videoIds).toEqual([vid(0, 2), "zaliaclip01"]);
    expect(rec.clipVideoIds).toEqual(["zaliaclip01"]);
    expect(r.report.videoAudioJoined).toBe(1);
  });

  it("oEmbed fills unplayed saved items and attributes them", async () => {
    const r = await run(fullTakeout(), {
      oembed: async (id) => (id === "bulk0000000" ? { title: "Paula Hartmann - Gespenst (Official Video)", author_name: "Paula Hartmann" } : null),
    });
    const item = r.saved.find((s) => s.videoId === "bulk0000000")!;
    expect(item.title).toBe("Paula Hartmann - Gespenst (Official Video)");
    expect(r.artists[item.artist].name).toBe("Paula Hartmann");
    // saved this year: added to the main queue over the play rule
    expect(r.enrichQueue.map((c) => c.name)).toContain("Paula Hartmann");
  });
});

describe("retime", () => {
  it("a 3 600 s length turns one entry into a long form; the rest stays", async () => {
    const r = await run(fullTakeout());
    const i = r.events.videoId.indexOf("loopvid0001");
    const r2 = retime(r, new Map([["loopvid0001", { sec: 3600, source: "youtube" }]]));
    expect(r.events.kind[i]).not.toBe("long");
    expect(r2.events.kind[i]).toBe("long");
    for (const k of ["t", "videoId", "artist", "channel", "deleted", "source", "rule"] as const) expect(r2.events[k]).toEqual(r.events[k]);
    expect(r2.artists.map((a) => a.key)).toEqual(r.artists.map((a) => a.key));
    expect(r2.saved).toEqual(r.saved);
    expect(r2.searches).toEqual(r.searches);
    expect(r2.report.counts.longForms).toBe(1);
  });

  it("Redbone 232 vs 327 s splits into two recordings and events follow", async () => {
    const evs: Ev[] = [];
    for (let d = 0; d < 30; d++) {
      evs.push({ at: T0 + d * DAY, id: "redbone0001", title: "Redbone", channel: "Childish Gambino - Topic" });
      evs.push({ at: T0 + d * DAY + 400 * S, id: "redbone0002", title: "Redbone", channel: "Childish Gambino - Topic" });
      evs.push({ at: T0 + d * DAY + 800 * S, id: vid(0, 0), title: "Noc", channel: "Zalia - Topic" });
    }
    const r = await run(ingested(evs));
    const before = r.recordings.filter((x) => x.title === "Redbone");
    expect(before).toHaveLength(1);
    const r2 = retime(r, new Map([["redbone0001", { sec: 232, source: "youtube" }], ["redbone0002", { sec: 327, source: "deezer" }]]));
    const red = r2.recordings.map((x, k) => ({ x, k })).filter(({ x }) => x.title === "Redbone");
    expect(red).toHaveLength(2);
    const a = r2.events.videoId.indexOf("redbone0001");
    const b = r2.events.videoId.indexOf("redbone0002");
    expect(r2.recordings[r2.events.recording[a]].videoIds).toEqual(["redbone0001"]);
    expect(r2.recordings[r2.events.recording[b]].videoIds).toEqual(["redbone0002"]);
    expect(r2.recordings[r2.events.recording[b]].key).toMatch(/#2$/);
    expect(new Set(red.map(({ x }) => x.songKey)).size).toBe(1);
    expect(r2.songs.find((s) => s.key === red[0].x.songKey)!.recordings.sort()).toEqual(red.map(({ k }) => k).sort());
  });
});

describe("completeSaved", () => {
  it("fills unplayed saved items in the background, checkpoints, and skips filled ones on resume", async () => {
    const r = await run(fullTakeout());
    const checkpoints: number[] = [];
    const asked: string[] = [];
    const fetcher = async (id: string) => {
      asked.push(id);
      return id === "bulk0000003" ? { title: "Paula Hartmann - Gespenst (Official Video)", author_name: "Paula Hartmann" } : { title: `Clip ${id}`, author_name: "Some Label Records" };
    };
    const done = await completeSaved(r, fetcher, { onCheckpoint: (p) => void checkpoints.push(p.saved.filter((s) => s.title).length) });
    expect(asked).toHaveLength(12);
    const item = done.saved.find((s) => s.videoId === "bulk0000003")!;
    expect(done.artists[item.artist].name).toBe("Paula Hartmann");
    expect(done.enrichQueue.map((c) => c.name)).toContain("Paula Hartmann");
    expect(done.events).toEqual(r.events);
    // resume: everything already has a title, nothing is asked again
    asked.length = 0;
    await completeSaved(done, fetcher);
    expect(asked).toEqual([]);
    expect(checkpoints).toEqual([]); // fewer than 25 items: no checkpoint
  });
});

describe("SEB-509 pkt 4", () => {
  it("a search is confirmed by a play, not by a skip", async () => {
    const evs = baseDays();
    const at = T0 + 25 * DAY;
    // Kizo skipped after 5 s, then Zalia played to the end
    evs.push({ at: at + 60 * S, id: vid(2, 1), title: "Oczy", channel: "Kizo - Topic" });
    evs.push({ at: at + 65 * S, id: vid(0, 1), title: "Bez Ciebie", channel: "Zalia - Topic" });
    evs.push({ at: at + 265 * S, id: vid(0, 2), title: "Noc", channel: "Zalia - Topic" });
    const searches: RawSearch[] = [{ query: "kizo", timeRaw: cet(at), tzLabel: "CET", timeIsUtc: false }];
    const r = await run(ingested(evs, { searches }));
    const k = r.events.t.indexOf(at + 60 * S);
    expect(r.events.kind[k]).toBe("skip");
    expect(r.searches).toEqual([]);
  });
});

describe("SEB-509 pkt 4 (przegląd)", () => {
  it("a played long form (a set) also confirms a search", async () => {
    const evs = baseDays();
    const at = T0 + 25 * DAY;
    evs.push({ at: at + 60 * S, id: "kizoset0001", title: "Kizo live set", channel: "Kizo - Topic" });
    evs.push({ at: at + 60 * S + 5400 * S, id: vid(0, 1), title: "Bez Ciebie", channel: "Zalia - Topic" });
    const searches: RawSearch[] = [{ query: "kizo", timeRaw: cet(at), tzLabel: "CET", timeIsUtc: false }];
    const r = await run(ingested(evs, { searches }), { knownDurations: new Map([["kizoset0001", { sec: 5400, source: "youtube" }]]) });
    expect(r.events.kind[r.events.videoId.indexOf("kizoset0001")]).toBe("long");
    expect(r.searches).toEqual([{ artist: artistIdx(r, "Kizo"), t: at }]);
  });
});

describe("SEB-509 pkt 7", () => {
  it("completeSaved attributes like extract: only Topic channels count as artist channels", async () => {
    const ing = fullTakeout();
    // a non-Topic artist known only from a title "A - T" on a YT Music play
    ing.watch[0].blocks.push(block({ at: T0 + 21 * DAY, id: "label000001", title: "Some Label Records - Showcase", channel: "Mixes", app: "ytm" }));
    const r = await run(ing);
    expect(artistIdx(r, "Some Label Records")).toBeGreaterThanOrEqual(0);
    const fetcher = async (id: string) => ({ title: `Clip ${id}`, author_name: "Some Label Records" });
    const done = await completeSaved(r, fetcher);
    const label = artistIdx(done, "Some Label Records");
    expect(done.saved.filter((s) => s.title?.startsWith("Clip ") && s.artist === label)).toEqual([]);
  });
});

describe("SEB-509 pkt 8", () => {
  it("retime keeps a version ending in #N apart from the plain version", async () => {
    const evs = baseDays();
    for (let d = 0; d < 3; d++) {
      evs.push({ at: T0 + d * DAY + 2000 * S, id: "remix000001", title: "Noc (Remix)", channel: "Zalia - Topic" });
      evs.push({ at: T0 + d * DAY + 2400 * S, id: "remix000002", title: "Noc (Remix#2)", channel: "Zalia - Topic" });
    }
    evs.sort((a, b) => a.at - b.at);
    const r = await run(ingested(evs));
    const keys = (x: ExtractResult) => x.recordings.filter((y) => y.title.startsWith("Noc") && y.version).map((y) => y.key).sort();
    expect(keys(r)).toHaveLength(2);
    expect(keys(retime(r, new Map()))).toEqual(keys(r));
  });
});

describe("SEB-509 pkt 6", () => {
  it("checkpoints by time (at most once a minute), not every 25 items", async () => {
    const r = await run(fullTakeout());
    let clock = 0;
    vi.spyOn(Date, "now").mockImplementation(() => (clock += 10_000));
    const checkpoints: number[] = [];
    await completeSaved(r, async (id) => ({ title: `Clip ${id}`, author_name: "Some Label Records" }), {
      onCheckpoint: (p) => void checkpoints.push(p.saved.filter((s) => s.title).length),
    });
    // 12 items, 10 s apart: a checkpoint about every 6 items, never 25 needed
    expect(checkpoints.length).toBeGreaterThanOrEqual(1);
    expect(checkpoints.length).toBeLessThanOrEqual(2);
  });
});
