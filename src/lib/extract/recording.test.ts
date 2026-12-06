import { describe, expect, it } from "vitest";
import { cleanTitle, groupRecordings, recordingKey, songKey } from "./recording";

describe("cleanTitle", () => {
  it.each([
    ["Vito Van (Official Video)", "Vito Van", null],
    ["Walking with Elephants (Original Mix)", "Walking with Elephants", null],
    ["Brazilian Soul (Daco Remix)", "Brazilian Soul", "daco remix"],
    ["Run My Shit Remix", "Run My Shit", "remix"],
    ["Live Fast Burn Slow", "Live Fast Burn Slow", null],
    ["Talk (Extended Mix)", "Talk", "extended mix"],
    ["Song (feat. X) [Explicit]", "Song", null],
    ["Song feat. X", "Song", null],
    ["Song - Radio Edit", "Song", "radio edit"],
    ["Song - Original Mix", "Song", null],
    ["Song (Live at Wembley)", "Song", "live at wembley"],
    ["Song (prod. Someone) 🔥", "Song", null],
    ["Song [LEAK]", "Song", null],
    ["Song (From \"Some Film\")", "Song", null],
    ["Song (Album Version)", "Song", null],
    ["Song (Sped Up)", "Song", "sped up"],
  ])("%s", (raw, clean, version) => {
    expect(cleanTitle(raw)).toEqual({ clean, version });
  });
});

describe("keys", () => {
  it("song key drops the version and the split suffix", () => {
    const a = recordingKey("fred again..", "Brazilian Soul", "daco remix");
    const b = recordingKey("fred again..", "brazilian soul", null);
    expect(a).not.toBe(b);
    expect(songKey(a)).toBe(songKey(b));
    expect(songKey(`${b}#2`)).toBe(songKey(b));
  });
});

const item = (videoId: string, title: string, o: Partial<{ artistKey: string; channelIsArtist: boolean; guests: string[] }> = {}) => ({
  videoId,
  artistKey: "artist",
  title,
  channelIsArtist: false,
  guests: [],
  ...o,
});

describe("groupRecordings", () => {
  it("same title, unknown durations: one recording", () => {
    const r = groupRecordings([item("aaaaaaaaaaa", "Vito Van"), item("bbbbbbbbbbb", "Vito Van (Official Video)")], new Map());
    expect(r).toHaveLength(1);
    expect(r[0].videoIds).toEqual(["aaaaaaaaaaa", "bbbbbbbbbbb"]);
    expect(r[0].title).toBe("Vito Van");
  });

  it("known durations more than 8 s apart split: Redbone 232 vs 327", () => {
    const r = groupRecordings(
      [item("aaaaaaaaaaa", "Redbone"), item("aaaaaaaaaaa", "Redbone"), item("bbbbbbbbbbb", "Redbone")],
      new Map([["aaaaaaaaaaa", 327], ["bbbbbbbbbbb", 232]])
    );
    expect(r).toHaveLength(2);
    // the version with more plays keeps the plain key
    expect(r.find((x) => x.videoIds.includes("aaaaaaaaaaa"))!.key).toBe(recordingKey("artist", "Redbone", null));
    expect(r.find((x) => x.videoIds.includes("bbbbbbbbbbb"))!.key).toBe(`${recordingKey("artist", "Redbone", null)}#2`);
    expect(new Set(r.map((x) => x.songKey)).size).toBe(1);
  });

  it("a music video never splits from the audio", () => {
    const r = groupRecordings(
      [item("aaaaaaaaaaa", "Song (Official Video)", { channelIsArtist: true }), item("bbbbbbbbbbb", "Song")],
      new Map([["aaaaaaaaaaa", 260], ["bbbbbbbbbbb", 232]])
    );
    expect(r).toHaveLength(1);
    expect(r[0].isVideoClip).toEqual([true, false]);
  });

  it("three durations: grouped by gaps over 8 s, unknown join the main group", () => {
    const r = groupRecordings(
      [item("a0000000000", "S"), item("a0000000000", "S"), item("b0000000000", "S"), item("c0000000000", "S"), item("d0000000000", "S")],
      new Map([["a0000000000", 200], ["b0000000000", 205], ["c0000000000", 300]])
    );
    expect(r.map((x) => x.videoIds)).toEqual([["a0000000000", "b0000000000", "d0000000000"], ["c0000000000"]]);
  });

  it("remix and original are two recordings of one song; guests merged", () => {
    const r = groupRecordings(
      [item("aaaaaaaaaaa", "Brazilian Soul (Daco Remix)", { guests: ["X"] }), item("bbbbbbbbbbb", "Brazilian Soul", { guests: ["X", "Y"] }), item("ccccccccccc", "Brazilian Soul")],
      new Map()
    );
    expect(r).toHaveLength(2);
    expect(r[0].songKey).toBe(r[1].songKey);
    expect(r[0].version).toBe("daco remix");
    expect(r[1].guests).toEqual(["X", "Y"]);
  });
});
