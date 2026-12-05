import { describe, expect, it } from "vitest";
import { fmtDateCompact, fmtDateShort, fmtHours, weekdayPhrase } from "./i18n";

describe("fmtDateShort", () => {
  it("puts the Polish month in the genitive after the day", () => {
    const genitive = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"];
    genitive.forEach((month, idx) => {
      const iso = `2026-${String(idx + 1).padStart(2, "0")}-01`;
      expect(fmtDateShort(iso, "pl")).toBe(`1 ${month}`);
    });
    expect(fmtDateShort("2026-05-01", "pl")).not.toBe("1 maj");
    expect(fmtDateShort("2026-09-17T23:40:00", "pl")).toBe("17 września");
  });

  it("keeps the short English form and passes through what it cannot parse", () => {
    expect(fmtDateShort("2026-05-01", "en")).toBe("May 1");
    expect(fmtDateShort("", "pl")).toBe("");
    expect(fmtDateShort("not a date", "pl")).toBe("not a date");
  });

  it("has a compact form for one-line lists", () => {
    expect(fmtDateCompact("2026-09-07", "pl")).toBe("07.09");
    expect(fmtDateCompact("2026-09-07", "en")).toBe("Sep 7");
  });
});

describe("weekdayPhrase", () => {
  it("gives the full Polish weekday in the accusative, with its preposition", () => {
    expect(weekdayPhrase("Sun", "pl")).toBe("w niedzielę");
    expect(weekdayPhrase("Tue", "pl")).toBe("we wtorek");
    expect(weekdayPhrase("Wed", "pl")).toBe("w środę");
    // the bundled demo stores full English names
    expect(weekdayPhrase("Friday", "pl")).toBe("w piątek");
  });

  it("gives the full English name and nothing for an unknown label", () => {
    expect(weekdayPhrase("Sat", "en")).toBe("Saturday");
    expect(weekdayPhrase("Nd", "pl")).toBe("");
    expect(weekdayPhrase("", "en")).toBe("");
  });
});

describe("fmtHours", () => {
  const plain = (s: string) => s.replace(/ /g, " ");
  it("shows minutes under one hour instead of a fraction of an hour", () => {
    expect(plain(fmtHours(0.2, "pl"))).toBe("12 min");
    expect(plain(fmtHours(0.2, "en"))).toBe("12 min");
    expect(plain(fmtHours(0.99, "pl"))).toBe("59 min");
    expect(plain(fmtHours(0.001, "en"))).toBe("1 min");
  });

  it("shows hours from one hour up, with godz. in Polish", () => {
    expect(plain(fmtHours(1, "pl"))).toBe("1 godz.");
    expect(plain(fmtHours(4.9, "pl"))).toBe("4,9 godz.");
    expect(fmtHours(4.9, "en")).toBe("4.9h");
    expect(fmtHours(4.9, "en", " hours")).toBe("4.9 hours");
  });
});
