import { describe, expect, it } from "vitest";
import { classifyScene, LABEL_CHANNEL_RE, normalizeArtist } from "./scenes";

describe("classifyScene (exact, normalized)", () => {
  it("matches known artists regardless of case, accents and punctuation", () => {
    expect(classifyScene("Kaz Bałagane")?.id).toBe("pl-rap");
    expect(classifyScene("kaz balagane")?.id).toBe("pl-rap");
    expect(classifyScene("Fred again..")?.id).toBe("uk-garage-drill");
    expect(classifyScene("DAWID PODSIADŁO")?.id).toBe("pl-pop");
  });

  it("has no substring false positives", () => {
    // old list matched "sb", "pat", "kaz", "rin", "oki", "future" anywhere in the name
    expect(classifyScene("Sabrina Carpenter")?.id).not.toBe("pl-rap");
    expect(classifyScene("Patrick Watson")).toBeNull();
    expect(classifyScene("Kazik")).toBeNull();
    expect(classifyScene("Karin Park")).toBeNull();
    expect(classifyScene("Okinawa Sounds")).toBeNull();
    expect(classifyScene("Future Islands")).toBeNull();
    expect(classifyScene("Daveed Diggs")).toBeNull();
  });

  it("returns null for unknown artists instead of defaulting to a city", () => {
    expect(classifyScene("Nova Fjord")).toBeNull();
    expect(classifyScene("")).toBeNull();
  });

  it("matches a credited part of a collaboration", () => {
    expect(classifyScene("Malik Montana & Kizo")?.id).toBe("pl-rap");
    expect(classifyScene("Unknown Singer feat. Rema")?.id).toBe("afrobeats");
    expect(classifyScene("Chase & Status")?.id).toBe("uk-garage-drill");
  });

  it("normalizes names", () => {
    expect(normalizeArtist("Żabson!")).toBe("zabson");
    expect(normalizeArtist("A$AP Rocky")).toBe("asap rocky");
  });

  it("label regex is word-bounded and label-agnostic", () => {
    expect(LABEL_CHANNEL_RE.test("Some Records")).toBe(true);
    expect(LABEL_CHANNEL_RE.test("ArtistVEVO")).toBe(true);
    expect(LABEL_CHANNEL_RE.test("Musical Cooking Channel")).toBe(false);
    expect(LABEL_CHANNEL_RE.test("Soundgarden Fan Club")).toBe(false);
  });

  it("keeps Atlanta for artists of the Atlanta scene; other US rap has the scene but no city", () => {
    for (const a of ["Future", "Gunna", "21 Savage", "Young Thug", "Migos"]) expect(classifyScene(a)?.city, a).toBe("atlanta");
    for (const a of ["Drake", "Eminem", "Kendrick Lamar", "Kanye West", "Post Malone", "Travis Scott"]) {
      expect(classifyScene(a)?.id, a).toBe("us-trap");
      expect(classifyScene(a)?.city, a).toBe("");
    }
  });
});
