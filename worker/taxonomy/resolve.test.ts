import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { CITY_DEFS, TAXONOMY_VERSION } from "./data";
import { resolveArtist, type ArtistFacts } from "./resolve";

const facts = (p: Partial<ArtistFacts> & { name: string }): ArtistFacts => ({ key: p.name.toLowerCase(), tags: [], similar: [], ...p });
const ens = (v: ReturnType<typeof resolveArtist>) => v.microgenres.map((m) => m.en);

describe("resolveArtist", () => {
  it("takes a hand-listed artist from the tables, city from the scene, not the country", () => {
    const v = resolveArtist(facts({ name: "Malik Montana", tags: [{ source: "musicbrainz", tag: "german hip hop", count: 1 }] }));
    expect(v.city).toBe("warsaw");
    expect(ens(v)).toContain("polski street trap");
    expect(v.scene).toBe("polish_street_trap");
    expect(v.approximate).toBe(false);
  });

  it("maps source tags of an unknown artist to microgenres and a city", () => {
    const v = resolveArtist(facts({
      name: "Testowy Garage",
      tags: [
        { source: "lastfm", tag: "uk garage", count: 100 },
        { source: "musicbrainz", tag: "house", count: 1 },
      ],
    }));
    expect(ens(v)).toContain("uk garage");
    expect(v.scene).toBe("uk_garage_stutter");
    expect(v.city).toBe("london");
    expect(v.approximate).toBe(false);
  });

  it("ignores source tags that contradict the tables", () => {
    const v = resolveArtist(facts({ name: "Kizo", tags: [{ source: "lastfm", tag: "techno", count: 100 }] }));
    expect(ens(v)).toEqual(["polski club-rap", "party trap pl", "summer club hip-hop"]);
    expect(v.city).toBe("warsaw");
  });

  it("finds a hand-listed artist by normalised name", () => {
    expect(resolveArtist(facts({ name: "malik  MONTANA" })).city).toBe("warsaw");
  });

  it("puts a deutschrap artist in Berlin", () => {
    const v = resolveArtist(facts({ name: "Nieznany Rapper", tags: [{ source: "wikidata", tag: "deutschrap", count: 1 }] }));
    expect(v.city).toBe("berlin");
    expect(v.scene).toBe("german_ndw_rap");
  });

  it("falls back to similar artists and marks the result approximate", () => {
    const sim = { tags: [{ tag: "polish hip hop", count: 1 }] };
    const v = resolveArtist(facts({ name: "Cichy Debiutant", similar: [sim, sim, sim] }));
    expect(v.approximate).toBe(true);
    expect(v.city).toBe("warsaw");
    expect(ens(v)).toContain("polish hip hop");
  });

  it("gives no city for genre tags that name no place", () => {
    for (const tag of ["hip hop", "trap", "rap/hip hop", "cloud rap", "southern hip hop", "techno", "hard techno", "drill", "garage", "alternative", "indie pop"]) {
      const v = resolveArtist(facts({ name: "Skądkolwiek", tags: [{ source: "lastfm", tag, count: 100 }] }));
      expect(v.city, tag).toBeNull();
      expect(v.scene, tag).not.toBeNull();
    }
  });

  it("takes the city from a tag that names the place, even next to a heavier generic tag", () => {
    const v = resolveArtist(facts({
      name: "Raper Z Polski",
      tags: [{ source: "lastfm", tag: "hip hop", count: 100 }, { source: "lastfm", tag: "polish hip hop", count: 40 }],
    }));
    expect(v.city).toBe("warsaw");
  });

  it("gives no city to similar artists who only share generic tags", () => {
    const sim = { tags: [{ tag: "hip hop", count: 1 }] };
    const v = resolveArtist(facts({ name: "Cichy Raper", similar: [sim, sim] }));
    expect(v.approximate).toBe(true);
    expect(v.city).toBeNull();
  });

  it("keeps Atlanta for the Atlanta scene only", () => {
    for (const name of ["Future", "Gunna", "Offset", "6LACK"]) expect(resolveArtist(facts({ name })).city, name).toBe("atlanta");
    for (const name of ["Eminem", "The Weeknd", "Billie Eilish", "Linkin Park", "Justin Bieber", "Wiz Khalifa", "Macklemore", "Snoop Dogg"]) {
      expect(resolveArtist(facts({ name })).city, name).toBeNull();
    }
    expect(CITY_DEFS.atlanta).toEqual({ pl: "Atlanta", en: "Atlanta" });
  });

  it("gives no city to a hand-listed techno artist without a hand-listed city", () => {
    expect(resolveArtist(facts({ name: "Moby" })).city).toBeNull();
    expect(resolveArtist(facts({ name: "Charlotte de Witte" })).city).toBe("berlin");
  });

  it("returns nothing when nothing is known", () => {
    expect(resolveArtist(facts({ name: "Nikt" }))).toEqual({ microgenres: [], scene: null, city: null, approximate: false });
  });

  it("keeps at most 5 microgenres with weights summing to 1, heaviest first", () => {
    const tags = ["uk garage", "deep house", "techno", "grime", "dubstep", "trance", "ambient"].map((tag, i) => ({ source: "lastfm", tag, count: 100 - i * 10 }));
    const v = resolveArtist(facts({ name: "Wielogatunkowy", tags }));
    expect(v.microgenres.length).toBe(5);
    expect(v.microgenres.reduce((s, m) => s + m.weight, 0)).toBeCloseTo(1, 6);
    const w = v.microgenres.map((m) => m.weight);
    expect([...w].sort((a, b) => b - a)).toEqual(w);
    expect(v.microgenres[0].en).toBe("uk garage");
  });

  it("drops generic and junk tags from the microgenres", () => {
    const v = resolveArtist(facts({ name: "Ogólny", tags: [{ source: "lastfm", tag: "hip hop", count: 100 }, { source: "lastfm", tag: "seen live", count: 90 }] }));
    expect(ens(v)).toEqual([]);
    expect(v.scene).toBe("us_trap_cloud");
  });

  it("gives Polish labels from the translation table", () => {
    const v = resolveArtist(facts({ name: "Malik Montana" }));
    expect(v.microgenres.find((m) => m.en === "polski street trap")?.pl).toBe("polski trap uliczny");
  });
});

describe("TAXONOMY_VERSION", () => {
  it("is stable across generator runs and matches the committed data", () => {
    const run = () => execFileSync("python3", ["scripts/port-taxonomy.py", "--version"], { encoding: "utf-8" }).trim();
    const a = run();
    expect(run()).toBe(a);
    expect(TAXONOMY_VERSION).toBe(a);
  });
});
