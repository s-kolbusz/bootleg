import { describe, expect, it } from "vitest";
import { detectSlashOrder, parseTakeoutDate, parseTakeoutDateParts } from "./dates";

const wall = (raw: string, order?: "dmy" | "mdy") => parseTakeoutDate(raw, order)?.iso ?? null;

describe("parseTakeoutDate", () => {
  it("reads Polish exports", () => {
    expect(wall("4 gru 2026, 15:22:10 CET")).toBe("2026-12-04T15:22:10");
    expect(wall("12 paź 2026, 09:05:00 CEST")).toBe("2026-10-12T09:05:00");
    expect(wall("1 lip 2026, 00:00:01 CEST")).toBe("2026-07-01T00:00:01");
  });

  it("reads English (US, AM/PM with narrow no-break space) and English (UK)", () => {
    expect(wall("Dec 4, 2026, 3:22:10 PM CET")).toBe("2026-12-04T15:22:10");
    expect(wall("Jan 1, 2026, 12:05:00 AM CET")).toBe("2026-01-01T00:05:00");
    expect(wall("Mar 9, 2026, 12:30:00 PM EST")).toBe("2026-03-09T12:30:00");
    expect(wall("4 Dec 2026, 15:22:10 GMT")).toBe("2026-12-04T15:22:10");
  });

  it("reads German numeric and named formats", () => {
    expect(wall("04.12.2026, 15:22:10 MEZ")).toBe("2026-12-04T15:22:10");
    expect(wall("4. Dez. 2026, 15:22:10 MEZ")).toBe("2026-12-04T15:22:10");
    expect(wall("3. März 2026, 08:00:00 MEZ")).toBe("2026-03-03T08:00:00");
  });

  it("reads French, Spanish, Portuguese and Italian month names", () => {
    expect(wall("4 déc. 2026, 15:22:10 UTC+1")).toBe("2026-12-04T15:22:10");
    expect(wall("10 juin 2026, 10:00:00 UTC+2")).toBe("2026-06-10T10:00:00");
    expect(wall("10 juil. 2026, 10:00:00 UTC+2")).toBe("2026-07-10T10:00:00");
    expect(wall("4 févr. 2026 à 15:22:10 UTC+1")).toBe("2026-02-04T15:22:10");
    expect(wall("4 dic 2026, 15:22:10 CET")).toBe("2026-12-04T15:22:10");
    expect(wall("4 ene 2026, 15:22:10 CET")).toBe("2026-01-04T15:22:10");
    expect(wall("4 de dez. de 2026 15:22:10 BRT")).toBe("2026-12-04T15:22:10");
    expect(wall("4 ago 2026, 15:22:10 CEST")).toBe("2026-08-04T15:22:10");
  });

  it("reads ISO timestamps from JSON as local wall clock", () => {
    const iso = "2026-06-15T10:20:30.123Z";
    const d = new Date(iso);
    const p = parseTakeoutDate(iso)!;
    expect(p.year).toBe(d.getFullYear());
    expect(p.hour).toBe(d.getHours());
    expect(p.tsMs).toBe(Math.floor(d.getTime() / 1000) * 1000);
  });

  it("uses the slash order hint only when the date is ambiguous", () => {
    expect(wall("4/12/2026, 15:22:10", "dmy")).toBe("2026-12-04T15:22:10");
    expect(wall("4/12/2026, 3:22:10 PM", "mdy")).toBe("2026-04-12T15:22:10");
    expect(wall("25/12/2026, 15:22:10", "mdy")).toBe("2026-12-25T15:22:10");
    expect(detectSlashOrder(["12/25/2026, 1:00:00 PM", "1/2/2026, 1:00:00 PM"])).toBe("mdy");
    expect(detectSlashOrder(["25/12/2026, 13:00:00"])).toBe("dmy");
  });

  it("returns weekday Monday = 0", () => {
    // 7 Dec 2026 is a Monday
    expect(parseTakeoutDate("7 gru 2026, 12:00:00 CET")!.weekday).toBe(0);
  });

  it("rejects garbage and impossible dates instead of guessing", () => {
    expect(parseTakeoutDate("")).toBeNull();
    expect(parseTakeoutDate("yesterday at noon")).toBeNull();
    expect(parseTakeoutDate("31 lut 2026, 10:00:00")).toBeNull();
    expect(parseTakeoutDate("4 xyz 2026, 10:00:00")).toBeNull();
  });
});

describe("parseTakeoutDateParts", () => {
  it("keeps the wall clock and the timezone label", () => {
    expect(parseTakeoutDateParts("5 gru 2026, 23:18:10 CET")).toEqual({
      wall: { year: 2026, month: 12, day: 5, hour: 23, minute: 18, second: 10 },
      tzLabel: "CET",
      utcMs: null,
    });
  });

  it("ISO from JSON is a real instant", () => {
    const p = parseTakeoutDateParts("2026-12-05T22:18:10.555Z")!;
    expect(p.utcMs).toBe(Date.UTC(2026, 11, 5, 22, 18, 10, 555));
    expect(p.wall).toEqual({ year: 2026, month: 12, day: 5, hour: 22, minute: 18, second: 10 });
  });

  it("reads labels after AM/PM, German and French offsets", () => {
    const en = parseTakeoutDateParts("Dec 4, 2026, 3:22:10 PM PST")!;
    expect(en.tzLabel).toBe("PST");
    expect(en.wall.hour).toBe(15);
    expect(parseTakeoutDateParts("04.12.2026, 15:22:10 MEZ")!.tzLabel).toBe("MEZ");
    expect(parseTakeoutDateParts("4 févr. 2026 à 15:22:10 UTC+1")!.tzLabel).toBe("UTC+1");
    expect(parseTakeoutDateParts("2026-12-04 15:22:10")!.tzLabel).toBeNull();
  });

  it("rejects what parseTakeoutDate rejects", () => {
    expect(parseTakeoutDateParts("31 lut 2026, 10:00:00")).toBeNull();
    expect(parseTakeoutDateParts("yesterday")).toBeNull();
  });
});
