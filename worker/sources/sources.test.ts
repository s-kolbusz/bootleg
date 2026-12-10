import { describe, expect, it } from "vitest";
import {
  DEEZER_DEFAULT_PICTURE,
  deezerArtistSearch,
  deezerTrackDetail,
  deezerTrackSearch,
  fakeFetch,
} from "./__fixtures__/fake";
import { deezerArtist, deezerSimilar, deezerTrack } from "./deezer";
import { QuotaError } from "./http";
import { lastfmTags } from "./lastfm";
import { mbArtist } from "./musicbrainz";
import { wdGenres, wdGenresByDeezer } from "./wikidata";
import { parseIsoDuration, ytDurations } from "./youtube";

describe("deezerArtist", () => {
  it("picks the namesake confirmed by a known track", async () => {
    const f = fakeFetch([
      ["search/artist", deezerArtistSearch([{ id: 1, name: "Igo" }, { id: 2, name: "IGO" }])],
      ["search/track", deezerTrackSearch([{ id: 50, title: "Pod wodą", artistId: 2, artist: "IGO" }])],
      ["/track/50", deezerTrackDetail(50, 2, "IGO", ["Gość"])],
    ]);
    const a = await deezerArtist(f, "Igo", ["Pod wodą"]);
    expect(a?.id).toBe(2);
    expect(a?.status).toBe("ok");
    expect(a?.image).toContain("/artist/2abc/");
    expect(a?.tracks["Pod wodą"]?.guests).toEqual(["Gość"]);
    expect(a?.tracks["Pod wodą"]?.releaseYear).toBe(2021);
  });
  it("gives no photo when two namesakes match and no track decides", async () => {
    const f = fakeFetch([["search/artist", deezerArtistSearch([{ id: 1, name: "Igo" }, { id: 2, name: "IGO" }])]]);
    const a = await deezerArtist(f, "Igo", []);
    expect(a?.status).toBe("ambiguous");
    expect(a?.image).toBeNull();
  });
  it("accepts a single matching candidate without titles", async () => {
    const f = fakeFetch([["search/artist", deezerArtistSearch([{ id: 7, name: "Ski Aggu" }, { id: 8, name: "Ski" }])]]);
    const a = await deezerArtist(f, "Ski Aggu", []);
    expect(a).toMatchObject({ id: 7, status: "ok" });
    expect(a?.image).not.toBeNull();
  });
  it("treats Deezer's default picture as no photo", async () => {
    const f = fakeFetch([["search/artist", deezerArtistSearch([{ id: 3, name: "Nowy", pic: DEEZER_DEFAULT_PICTURE }])]]);
    expect((await deezerArtist(f, "Nowy", []))?.image).toBeNull();
  });
  it("returns null when nobody matches", async () => {
    const f = fakeFetch([["search/artist", deezerArtistSearch([{ id: 3, name: "Ktoś Inny" }])]]);
    expect(await deezerArtist(f, "Nikt", [])).toBeNull();
  });
});

describe("deezerTrack and deezerSimilar", () => {
  it("returns album, cover, length and guests of the matching artist's track", async () => {
    const f = fakeFetch([
      ["search/track", deezerTrackSearch([{ id: 9, title: "X", artistId: 4, artist: "Inny" }, { id: 10, title: "X", artistId: 5, artist: "Malik Montana" }])],
      ["/track/10", deezerTrackDetail(10, 5, "Malik Montana", ["Mr. Polska"])],
    ]);
    expect(await deezerTrack(f, "Malik Montana", "X (Official Video)")).toEqual({
      artistId: 5,
      album: "Album",
      cover: "https://e-cdns-images.dzcdn.net/images/cover/10/1000x1000.jpg",
      durationSec: 201,
      releaseYear: 2021,
      guests: ["Mr. Polska"],
    });
  });
  it("lists at most 10 similar artists", async () => {
    const f = fakeFetch([["/related", { data: Array.from({ length: 15 }, (_, i) => ({ name: `A${i}` })) }]]);
    expect(await deezerSimilar(f, 5)).toHaveLength(10);
  });
});

describe("mbArtist", () => {
  const lookup = { id: "mb-2", country: "PL", tags: [{ name: "polish hip hop", count: 3 }, { name: "seen live", count: 9 }] };
  it("verifies through a recording", async () => {
    const f = fakeFetch([
      ["ws/2/recording", { recordings: [{ "artist-credit": [{ artist: { id: "mb-2", name: "Kizo" } }] }] }],
      ["ws/2/artist/mb-2", lookup],
    ]);
    expect(await mbArtist(f, "Kizo", ["Hot"])).toEqual({ mbid: "mb-2", verified: true, country: "PL", tags: [{ tag: "polish hip hop", count: 3 }] });
  });
  it("falls back to a name search when the recording belongs to someone else", async () => {
    const f = fakeFetch([
      ["ws/2/recording", { recordings: [{ "artist-credit": [{ artist: { id: "mb-9", name: "Ktoś" } }] }] }],
      ["ws/2/artist?", { artists: [{ id: "mb-2", name: "Kizo", score: 100 }] }],
      ["ws/2/artist/mb-2", lookup],
    ]);
    expect((await mbArtist(f, "Kizo", ["Hot"]))?.verified).toBe(false);
  });
});

describe("wdGenres", () => {
  it("reads genre labels through the MusicBrainz id", async () => {
    const f = fakeFetch([
      ["list=search", { query: { search: [{ title: "Q1" }] } }],
      [/ids=Q1&props=claims/, { entities: { Q1: { claims: { P136: [{ mainsnak: { datavalue: { value: { id: "Q11401" } } } }] } } } }],
      [/ids=Q11401&props=labels/, { entities: { Q11401: { labels: { en: { value: "hip hop music" } } } } }],
    ]);
    expect(await wdGenres(f, { mbid: "mb-2" })).toEqual({ genres: ["hip hop music"] });
    expect(f.calls[0]).toContain("P434%3Dmb-2");
  });
  it("finds the entity by its Deezer artist id (P2722), without MusicBrainz", async () => {
    const f = fakeFetch([
      ["list=search", { query: { search: [{ title: "Q1" }] } }],
      [/ids=Q1&props=claims/, { entities: { Q1: { claims: { P136: [{ mainsnak: { datavalue: { value: { id: "Q11401" } } } }] } } } }],
      [/ids=Q11401&props=labels/, { entities: { Q11401: { labels: { en: { value: "hip hop music" } } } } }],
    ]);
    expect(await wdGenres(f, { deezerId: 27 })).toEqual({ genres: ["hip hop music"] });
    expect(f.calls[0]).toContain("P2722%3D27");
  });
});

describe("wdGenresByDeezer", () => {
  const b = (dz: string, item: string, g?: string) => ({ dz: { value: dz }, item: { value: `http://www.wikidata.org/entity/${item}` }, ...(g ? { gLabel: { value: g } } : {}) });
  it("asks for many Deezer ids in one SPARQL query and groups the genre labels", async () => {
    const f = fakeFetch([["query.wikidata.org/sparql", { results: { bindings: [b("5", "Q5", "trap music"), b("5", "Q5", "hip hop music"), b("6", "Q6")] } }]]);
    const m = await wdGenresByDeezer(f, [5, 6, 7]);
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0]).toContain("format=json");
    expect(m.get(5)).toEqual(["trap music", "hip hop music"]);
    expect(m.get(6)).toEqual([]);
    expect(m.has(7)).toBe(false);
  });
  it("skips a Deezer id that two Wikidata entities claim: it may be the wrong artist", async () => {
    const f = fakeFetch([["query.wikidata.org/sparql", { results: { bindings: [b("5", "Q5", "trap music"), b("5", "Q9", "jazz")] } }]]);
    expect((await wdGenresByDeezer(f, [5])).has(5)).toBe(false);
  });
});

describe("lastfmTags", () => {
  it("keeps tags with weight ≥ 10", async () => {
    const f = fakeFetch([["artist.gettoptags", { toptags: { "@attr": { artist: "Fred again.." }, tag: [{ name: "UK Garage", count: 35 }, { name: "x", count: 5 }] } }]]);
    expect(await lastfmTags(f, "k", "Fred again..")).toEqual([{ tag: "UK Garage", count: 35 }]);
  });
  it("is null when autocorrect lands on another artist", async () => {
    const f = fakeFetch([["artist.gettoptags", { toptags: { "@attr": { artist: "Somebody Else" }, tag: [{ name: "pop", count: 100 }] } }]]);
    expect(await lastfmTags(f, "k", "Fred again..")).toBeNull();
  });
});

describe("ytDurations", () => {
  it("parses ISO 8601 and skips live streams", async () => {
    expect(parseIsoDuration("PT1H2M3S")).toBe(3723);
    const f = fakeFetch([["youtube/v3/videos", { items: [{ id: "aaaaaaaaaaa", contentDetails: { duration: "PT3M2S" } }, { id: "bbbbbbbbbbb", contentDetails: { duration: "P0D" } }] }]]);
    expect(await ytDurations(f, "k", ["aaaaaaaaaaa", "bbbbbbbbbbb"])).toEqual({ aaaaaaaaaaa: 182 });
  });
  it("throws QuotaError when the daily quota is gone", async () => {
    const f = fakeFetch([["youtube/v3/videos", { error: { errors: [{ reason: "quotaExceeded" }] } }, 403]]);
    await expect(ytDurations(f, "k", ["aaaaaaaaaaa"])).rejects.toBeInstanceOf(QuotaError);
  });
  it("refuses more than 50 ids", async () => {
    await expect(ytDurations(fakeFetch([]), "k", Array(51).fill("aaaaaaaaaaa"))).rejects.toThrow();
  });
});
