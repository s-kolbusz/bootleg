import { describe, expect, it } from "vitest";
import { artistKey, artistWords, attribute, topicArtistKeys } from "./artist";
import type { Entry } from "./entries";

const e = (title: string, channelName: string, o: Partial<Entry> = {}): Entry => ({
  t: 0,
  videoId: "aaaaaaaaaaa",
  source: "yt",
  title,
  channelName,
  channelId: "UCxxxxxxxx",
  deleted: false,
  ...o,
});
const ctx = (topic: string[] = [], known: string[] = []) => ({ topicKeys: new Set(topic.map(artistKey)), knownArtistChannels: new Set(known) });

describe("artistKey and artistWords", () => {
  it("normalizes case, diacritics, VEVO/Official, dots and spaces", () => {
    expect(artistKey("Fred again . .")).toBe(artistKey("Fred again.."));
    expect(artistKey("Kaz Bałagane")).toBe("kaz balagane");
    expect(artistKey("Paula Hartmann VEVO")).toBe("paula hartmann");
    expect(artistKey("Taco Hemingway Official")).toBe("taco hemingway");
  });

  it("words for search matching", () => {
    expect(artistWords("Fred again..")).toEqual(["fred", "again"]);
    expect(artistWords("Kaz Bałagane")).toEqual(["kaz", "balagane"]);
  });

  it("topic keys from - Topic channels", () => {
    const keys = topicArtistKeys([e("x", "Zalia - Topic"), e("y", "Some Uploader"), e("z", "Release - Topic")]);
    expect([...keys]).toEqual(["zalia"]);
  });
});

describe("attribute", () => {
  it("Topic channel", () => {
    expect(attribute(e("tylko kochaj mnie", "Zalia - Topic"), ctx())).toMatchObject({ artist: "Zalia", artistKey: "zalia", collective: false, via: "topic", titleForRecording: "tylko kochaj mnie" });
  });

  it("collective channels have no artist", () => {
    expect(attribute(e("Some Song", "Release - Topic"), ctx())).toMatchObject({ artist: null, artistKey: null, collective: true });
    expect(attribute(e("Some Song", "Various Artists"), ctx())).toMatchObject({ artist: null, collective: true });
  });

  it("set channels: the part before | or :", () => {
    expect(attribute(e("Fred again.. | Boiler Room: London", "Boiler Room"), ctx())).toMatchObject({ artist: "Fred again..", via: "set" });
    expect(attribute(e("Fred again..: Tiny Desk Concert", "NPR Music"), ctx())).toMatchObject({ artist: "Fred again..", via: "set" });
  });

  it("known artist channel", () => {
    expect(attribute(e("Pollo", "Taco Hemingway"), ctx(["Taco Hemingway"]))).toMatchObject({ artist: "Taco Hemingway", via: "channel" });
    expect(attribute(e("Pollo", "Anyone", { channelId: "UCknown" }), ctx([], ["UCknown"]))).toMatchObject({ artist: "Anyone", via: "channel" });
  });

  it("known artist channel: 'Channel feat. X - T' keeps T and the guests", () => {
    expect(attribute(e("NOVA FJORD feat. PAPER KITE & LUMEN - GLASS HOURS", "NOVA FJORD"), ctx(["NOVA FJORD"]))).toMatchObject({
      artist: "NOVA FJORD",
      via: "channel",
      titleForRecording: "GLASS HOURS",
      guests: ["PAPER KITE", "LUMEN"],
    });
    expect(attribute(e("NOVA FJORD FEAT. LUMEN - \"QUIET ROOMS\" (Official Video)", "NOVA FJORD"), ctx(["NOVA FJORD"])).titleForRecording).toBe("\"QUIET ROOMS\" (Official Video)");
  });

  it("A - T: the side equal to the channel is the artist", () => {
    expect(attribute(e("Liebesbriefe - fyne (Official Video)", "fyne"), ctx())).toMatchObject({ artist: "fyne", via: "title", titleForRecording: "Liebesbriefe (Official Video)" });
    expect(attribute(e("Russ - Brooklyn Freestyle", "SwagyTracks"), ctx())).toMatchObject({ artist: "Russ", via: "title", titleForRecording: "Brooklyn Freestyle" });
    expect(attribute(e("Russ – Brooklyn Freestyle", "SwagyTracks"), ctx()).artist).toBe("Russ");
  });

  it("guests from the artist part and brackets", () => {
    expect(attribute(e("KREIML & SAMURAI feat. MONOBROTHER - Wiener", "honigdachs"), ctx())).toMatchObject({ artist: "KREIML", guests: ["SAMURAI", "MONOBROTHER"] });
    expect(attribute(e("A x B - T", "uploader"), ctx())).toMatchObject({ artist: "A", guests: ["B"] });
    expect(attribute(e("Max - T", "uploader"), ctx())).toMatchObject({ artist: "Max", guests: [] });
    expect(attribute(e("Song (feat. Jozzy)", "Fred again.. - Topic"), ctx())).toMatchObject({ artist: "Fred again..", guests: ["Jozzy"] });
  });

  it("& and , never split on Topic channels; known names keep their comma", () => {
    expect(attribute(e("Song", "Chase & Status - Topic"), ctx())).toMatchObject({ artist: "Chase & Status", guests: [] });
    expect(attribute(e("Tyler, The Creator - EARFQUAKE", "some uploader"), ctx(["Tyler, The Creator"]))).toMatchObject({ artist: "Tyler, The Creator", guests: [] });
  });

  it("labels and uploaders are not artists", () => {
    expect(attribute(e("Destro | Rap Generation | Prime Video Polska", "Prime Video Polska"), ctx())).toMatchObject({ artist: null, via: "none" });
    expect(attribute(e("Some clip", "AsfaltRecords"), ctx()).artist).toBeNull();
    expect(attribute(e("Some clip", "Big Beat Records"), ctx()).artist).toBeNull();
  });

  it("plain channel name when nothing else fits", () => {
    expect(attribute(e("Gespenst", "Paula Hartmann"), ctx())).toMatchObject({ artist: "Paula Hartmann", via: "channel-name" });
  });

  it("deleted video has no artist", () => {
    expect(attribute(e("https://www.youtube.com/watch?v=aaaaaaaaaaa", "", { deleted: true }), ctx())).toMatchObject({ artist: null, via: "none" });
  });
});
