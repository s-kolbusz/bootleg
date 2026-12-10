import { describe, expect, it } from "vitest";
import type { RawBlock } from "../takeout/history";
import { TakeoutError } from "../takeout/errors";
import { buildEntries, searchTimes } from "./entries";

const Z = "Europe/Warsaw";
const PL = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];
const p2 = (n: number) => String(n).padStart(2, "0");
/** HTML timestamp for a UTC instant, written as fixed UTC+1 "CET" like the real export. */
const cet = (utc: number) => {
  const d = new Date(utc + 3600_000);
  return `${d.getUTCDate()} ${PL[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} CET`;
};
const T0 = Date.UTC(2026, 6, 1, 18, 0, 0); // summer: CET label is still UTC+1

function html(id: string, utc: number, o: Partial<RawBlock> = {}): RawBlock {
  return {
    sourceApp: "YouTube Music",
    title: `Song ${id}`,
    artistRaw: "Zalia - Topic",
    url: `https://music.youtube.com/watch?v=${id}`,
    timeRaw: cet(utc),
    isAd: false,
    channelUrl: "https://www.youtube.com/channel/UCgL-COdtrC4nhUkBie4vBDA",
    tzLabel: "CET",
    timeIsUtc: false,
    ...o,
  };
}
function json(id: string, utc: number, o: Partial<RawBlock> = {}): RawBlock {
  return html(id, utc, { timeRaw: new Date(utc + 555).toISOString(), tzLabel: null, timeIsUtc: true, ...o });
}
const file = (label: string, blocks: RawBlock[], kind: "html" | "json" = "html") => ({ label, kind, blocks });
const ids = ["aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc"];
const three = () => ids.map((id, i) => html(id, T0 + i * 200_000));

describe("buildEntries", () => {
  it("drops ads and counts them; times become UTC", () => {
    const r = buildEntries([file("a", [...three(), html("ddddddddddd", T0 + 50_000, { isAd: true })])], Z);
    expect(r.entries).toHaveLength(3);
    expect(r.skipped).toEqual({ ads: 1, noVideoId: 0, badDate: 0 });
    // CET wall clock minus one hour, also in July
    expect(r.entries[0].t).toBe(T0);
    expect(r.entries[0]).toMatchObject({ videoId: "aaaaaaaaaaa", source: "ytm", channelName: "Zalia - Topic", channelId: "UCgL-COdtrC4nhUkBie4vBDA", deleted: false });
    expect(r.timezone).toEqual({ label: "CET", offsetMin: 60, deviceZone: Z, assumed: false });
  });

  it("the same export given twice equals one", () => {
    const r = buildEntries([file("a", three()), file("b", three())], Z);
    expect(r.entries).toHaveLength(3);
    expect(r.merged).toEqual({ files: 2, exactDuplicates: 3, nearPairs: 0, titlesRestored: 0 });
  });

  it("HTML and JSON of the same export merge on the UTC second (JSON has ms)", () => {
    const h = three();
    const j = ids.map((id, i) => json(id, T0 + i * 200_000));
    const r = buildEntries([file("h", h), file("j", j, "json")], Z);
    expect(r.entries).toHaveLength(3);
    expect(r.merged.exactDuplicates).toBe(3);
    expect(r.entries.map((e) => e.t)).toEqual(buildEntries([file("h", h)], Z).entries.map((e) => e.t));
  });

  it("the same video 40 s apart in two files stays as two entries", () => {
    const r = buildEntries([file("a", [html("aaaaaaaaaaa", T0)]), file("b", [html("aaaaaaaaaaa", T0 + 40_000)])], Z);
    expect(r.entries).toHaveLength(2);
    expect(r.merged.nearPairs).toBe(1);
  });

  it("a real title wins over a URL title (deleted video restored)", () => {
    const gone = html("aaaaaaaaaaa", T0, { title: "https://www.youtube.com/watch?v=aaaaaaaaaaa", artistRaw: "", channelUrl: "" });
    const a = buildEntries([file("a", [gone])], Z);
    expect(a.entries[0].deleted).toBe(true);
    const r = buildEntries([file("a", [gone]), file("b", [html("aaaaaaaaaaa", T0)])], Z);
    expect(r.entries).toHaveLength(1);
    expect(r.entries[0]).toMatchObject({ title: "Song aaaaaaaaaaa", deleted: false, channelName: "Zalia - Topic" });
    expect(r.merged.titlesRestored).toBe(1);
  });

  it("unreadable dates: error above 20%, counted below", () => {
    const ten = Array.from({ length: 10 }, (_, i) => html(`v${String(i).padStart(10, "0")}`, T0 + i * 200_000));
    const bad3 = ten.map((b, i) => (i < 3 ? { ...b, timeRaw: "il y a longtemps" } : b));
    expect(() => buildEntries([file("a", bad3)], Z)).toThrow(TakeoutError);
    try {
      buildEntries([file("a", bad3)], Z);
    } catch (e) {
      expect((e as TakeoutError).code).toBe("unsupported-format");
    }
    const bad1 = ten.map((b, i) => (i < 1 ? { ...b, timeRaw: "il y a longtemps" } : b));
    expect(buildEntries([file("a", bad1)], Z).skipped.badDate).toBe(1);
  });

  it("entries without a video link are counted, not kept", () => {
    const r = buildEntries([file("a", [...three(), html("x", T0, { url: "https://www.youtube.com/post/abc" })])], Z);
    expect(r.entries).toHaveLength(3);
    expect(r.skipped.noVideoId).toBe(1);
  });

  it("sources per file and history start", () => {
    const r = buildEntries([file("a", three()), file("b", [html("ddddddddddd", T0 - 86_400_000)])], Z);
    expect(r.sources).toEqual([
      { name: "a", kind: "html", role: "watch", entries: 3, from: new Date(T0).toISOString(), to: new Date(T0 + 400_000).toISOString() },
      { name: "b", kind: "html", role: "watch", entries: 1, from: new Date(T0 - 86_400_000).toISOString(), to: new Date(T0 - 86_400_000).toISOString() },
    ]);
    expect(r.historyStart).toBe(T0 - 86_400_000);
    expect(r.entries.map((e) => e.t)).toEqual([...r.entries.map((e) => e.t)].sort((a, b) => a - b));
  });

  it("regular YouTube entries keep their product", () => {
    const r = buildEntries([file("a", [html("aaaaaaaaaaa", T0, { sourceApp: "YouTube" })])], Z);
    expect(r.entries[0].source).toBe("yt");
  });
});

describe("searchTimes", () => {
  it("converts search times like the history", () => {
    const out = searchTimes([{ query: "fred again", timeRaw: "5 gru 2026, 23:18:10 CET", tzLabel: "CET", timeIsUtc: false }], Z);
    expect(out).toEqual([{ query: "fred again", t: Date.UTC(2026, 11, 5, 22, 18, 10) }]);
    const j = searchTimes([{ query: "x", timeRaw: "2026-12-05T22:18:10.555Z", tzLabel: null, timeIsUtc: true }], Z);
    expect(j[0].t).toBe(Date.UTC(2026, 11, 5, 22, 18, 10));
  });

  it("the same search from two exports counts once (query and UTC second)", () => {
    const out = searchTimes(
      [
        { query: "fred again", timeRaw: "5 gru 2026, 23:18:10 CET", tzLabel: "CET", timeIsUtc: false },
        { query: "fred again", timeRaw: "2026-12-05T22:18:10.555Z", tzLabel: null, timeIsUtc: true },
        { query: "fred again", timeRaw: "2026-12-05T22:19:10.000Z", tzLabel: null, timeIsUtc: true },
      ],
      Z
    );
    expect(out.map((s) => s.t)).toEqual([Date.UTC(2026, 11, 5, 22, 18, 10), Date.UTC(2026, 11, 5, 22, 19, 10)]);
  });
});

describe("SEB-509 pkt 2", () => {
  it("HTML without a zone label after JSON still marks the timezone as assumed", () => {
    const j = [json("aaaaaaaaaaa", T0)];
    const bare = html("bbbbbbbbbbb", T0 + 200_000);
    const h = [{ ...bare, timeRaw: bare.timeRaw.replace(/ CET$/, ""), tzLabel: null }];
    const r = buildEntries([file("j", j, "json"), file("h", h)], Z);
    expect(r.entries).toHaveLength(2);
    expect(r.timezone.assumed).toBe(true);
  });
});
