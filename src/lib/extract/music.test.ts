import { describe, expect, it } from "vitest";
import type { Entry } from "./entries";
import { classifyMusic } from "./music";

let n = 0;
const e = (source: "ytm" | "yt", title: string, channelName: string, o: Partial<Entry> = {}): Entry => ({
  t: n++,
  videoId: `v${String(n).padStart(10, "0")}`,
  source,
  title,
  channelName,
  channelId: `UC${channelName.replace(/\W/g, "")}`,
  deleted: false,
  ...o,
});
const opts = (o: Partial<{ includeRegularYt: boolean; knownArtistChannels: Set<string>; topicArtistKeys: Set<string> }> = {}) => ({
  includeRegularYt: true,
  knownArtistChannels: new Set<string>(),
  topicArtistKeys: new Set<string>(),
  ...o,
});
const one = (x: Entry, o = opts(), rest: Entry[] = []) => classifyMusic([...rest, x], o)[rest.length];

describe("classifyMusic", () => {
  it("rule 1: everything in YouTube Music, non-music words ignored", () => {
    expect(one(e("ytm", "Podcast o rapie", "Ktoś"))).toBe(1);
  });

  it("rule 2: - Topic channel on regular YouTube", () => {
    expect(one(e("yt", "tylko kochaj mnie", "Zalia - Topic"))).toBe(2);
  });

  it("rule 3: the same video was played in YouTube Music", () => {
    const ytm = e("ytm", "Song", "Someone", { videoId: "sharedvid01" });
    expect(one(e("yt", "Song", "Someone uploads", { videoId: "sharedvid01" }), opts(), [ytm])).toBe(3);
  });

  it("rule 4: artist channels", () => {
    const keys = new Set(["taco hemingway"]);
    expect(one(e("yt", "Pollo", "Taco Hemingway"), opts({ topicArtistKeys: keys }))).toBe(4);
    expect(one(e("yt", "Taco Hemingway – wywiad", "Taco Hemingway"), opts({ topicArtistKeys: keys }))).toBe(0);
    expect(one(e("yt", "Pollo", "Taco Hemingway VEVO"), opts({ topicArtistKeys: keys }))).toBe(4);
    expect(one(e("yt", "Anything", "X", { channelId: "UCknown" }), opts({ knownArtistChannels: new Set(["UCknown"]) }))).toBe(4);
    const ytmOnChannel = e("ytm", "A", "Kanał", { channelId: "UCkanal" });
    expect(one(e("yt", "B", "Kanał", { channelId: "UCkanal" }), opts(), [ytmOnChannel])).toBe(4);
  });

  it("rule 5: title or VEVO signals, for everyone", () => {
    expect(one(e("yt", "Paula Hartmann - Gespenst (Official Video)", "Some Uploader"))).toBe(5);
    expect(one(e("yt", "Gespenst", "PaulaHartmannVEVO"))).toBe(5);
    expect(one(e("yt", "Trailer (Official Video)", "Studio"))).toBe(0);
  });

  it("not music without signals", () => {
    expect(one(e("yt", "Relax Music BGM CHANNEL", "Relax"))).toBe(0);
  });

  it("the switch turns rules 2-5 off", () => {
    const keys = new Set(["taco hemingway"]);
    const o = opts({ includeRegularYt: false, topicArtistKeys: keys, knownArtistChannels: new Set(["UCknown"]) });
    const ytm = e("ytm", "Song", "Someone", { videoId: "sharedvid02" });
    expect(classifyMusic([ytm, e("yt", "x", "Zalia - Topic"), e("yt", "Song", "u", { videoId: "sharedvid02" }), e("yt", "Pollo", "Taco Hemingway"), e("yt", "A - B (Official Video)", "u")], o)).toEqual([1, 0, 0, 0, 0]);
  });

  it("history with no YouTube Music at all still finds music", () => {
    const list = [e("yt", "x", "Zalia - Topic"), e("yt", "Paula Hartmann - Gespenst (Official Video)", "u"), e("yt", "Cooking", "Chef")];
    expect(classifyMusic(list, opts())).toEqual([2, 5, 0]);
  });
});
