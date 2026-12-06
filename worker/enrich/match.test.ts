import { describe, expect, it } from "vitest";
import { artistMatches, cleanTag, cleanTitle, normKey } from "./match";

describe("artistMatches", () => {
  it("ignores case, punctuation and accents", () => {
    expect(artistMatches("Malik Montana", "MALIK MONTANA")).toBe(true);
    expect(artistMatches("Tyler, The Creator", "Tyler The Creator")).toBe(true);
    expect(artistMatches("Kaz Bałagane", "Kaz Balagane")).toBe(true);
  });
  it("does not take a shorter name for a longer one", () => {
    expect(artistMatches("Igo", "Igor Herbut")).toBe(false);
    expect(artistMatches("Ski Aggu", "Ski")).toBe(false);
  });
  it("accepts a credit that contains the name", () => {
    expect(artistMatches("Malik Montana", "Malik Montana & Mr. Polska")).toBe(true);
  });
  it("is false for empty input", () => {
    expect(artistMatches("", "x")).toBe(false);
  });
});

describe("normKey", () => {
  it("keeps only folded letters and digits", () => {
    expect(normKey("Fred again..")).toBe("fredagain");
    expect(normKey("Żabson")).toBe("zabson");
  });
});

describe("cleanTitle", () => {
  it("drops brackets and featured artists", () => {
    expect(cleanTitle("Plain Jane (feat. X) [Official Video]")).toBe("Plain Jane");
    expect(cleanTitle("Decyzje feat. Vito")).toBe("Decyzje");
  });
});

describe("cleanTag", () => {
  it("canonicalises and drops noise", () => {
    expect(cleanTag("Hip-Hop", "x")).toBe("hip hop");
    expect(cleanTag("seen live", "x")).toBeNull();
    expect(cleanTag("male vocalists", "x")).toBeNull();
    expect(cleanTag("2019", "x")).toBeNull();
    expect(cleanTag("90s", "x")).toBeNull();
    expect(cleanTag("Fred again..", "Fred again..")).toBeNull();
    expect(cleanTag("  UK   Garage ", "x")).toBe("uk garage");
  });
});
