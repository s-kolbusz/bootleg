import { describe, expect, it } from "vitest";
import { TZ_OFFSETS } from "./lexicon";
import { localParts, resolveOffset, toUtcMs } from "./time";

const JULY = Date.UTC(2026, 6, 15, 12);
const JAN = Date.UTC(2026, 0, 15, 12);

describe("resolveOffset", () => {
  it("CET is a fixed UTC+1, also in summer", () => {
    expect(resolveOffset("CET", "Europe/Warsaw", JULY)).toEqual({ offsetMin: 60, assumed: false });
    expect(resolveOffset("MEZ", "Europe/Berlin", JULY)).toEqual({ offsetMin: 60, assumed: false });
    expect(resolveOffset("PST", "Europe/Warsaw", JAN)).toEqual({ offsetMin: -480, assumed: false });
  });

  it("ambiguous labels follow the device zone", () => {
    expect(resolveOffset("CST", "America/Chicago", JAN).offsetMin).toBe(-360);
    expect(resolveOffset("CST", "Asia/Shanghai", JAN).offsetMin).toBe(480);
    expect(resolveOffset("IST", "Asia/Kolkata", JAN).offsetMin).toBe(330);
    expect(resolveOffset("IST", "Europe/Dublin", JAN).offsetMin).toBe(60);
    expect(resolveOffset("BST", "Europe/London", JAN).offsetMin).toBe(60);
    expect(resolveOffset("BST", "Asia/Dhaka", JAN).offsetMin).toBe(360);
  });

  it("ambiguous label with no matching meaning falls back to the device, assumed", () => {
    expect(resolveOffset("CST", "Europe/Warsaw", JULY)).toEqual({ offsetMin: 120, assumed: true });
  });

  it("unknown or missing label: device offset on that day, assumed", () => {
    expect(resolveOffset("XYZ", "Europe/Warsaw", JULY)).toEqual({ offsetMin: 120, assumed: true });
    expect(resolveOffset(null, "Europe/Warsaw", JAN)).toEqual({ offsetMin: 60, assumed: true });
  });

  it("literal offsets (French exports)", () => {
    expect(resolveOffset("UTC+1", "Europe/Paris", JULY)).toEqual({ offsetMin: 60, assumed: false });
    expect(resolveOffset("GMT-05:30", "Europe/Paris", JULY)).toEqual({ offsetMin: -330, assumed: false });
    expect(resolveOffset("GMT", "Europe/Paris", JULY)).toEqual({ offsetMin: 0, assumed: false });
  });

  it("the table keeps every meaning of ambiguous labels", () => {
    expect(TZ_OFFSETS.CST).toEqual([-360, 480]);
    expect(TZ_OFFSETS.IST).toEqual([330, 60, 120]);
    expect(TZ_OFFSETS.BST).toEqual([60, 360]);
  });
});

describe("toUtcMs and localParts", () => {
  it("wall clock minus offset", () => {
    expect(toUtcMs({ year: 2026, month: 7, day: 1, hour: 0, minute: 30, second: 0 }, 60)).toBe(Date.UTC(2026, 5, 30, 23, 30, 0));
  });

  it("local time in the device zone, with DST", () => {
    expect(localParts(Date.UTC(2026, 5, 30, 23, 30, 0), "Europe/Warsaw")).toMatchObject({ year: 2026, month: 7, day: 1, hour: 1, dateKey: "2026-07-01" });
    expect(localParts(Date.UTC(2026, 0, 31, 23, 30, 0), "Europe/Warsaw")).toMatchObject({ month: 2, day: 1, hour: 0 });
  });

  it("another device zone shifts local hours, not the instant", () => {
    expect(localParts(Date.UTC(2026, 5, 30, 23, 30, 0), "America/New_York")).toMatchObject({ day: 30, hour: 19, month: 6 });
  });

  it("weekday Monday = 0", () => {
    // 7 Dec 2026 is a Monday
    expect(localParts(Date.UTC(2026, 11, 7, 12), "Europe/Warsaw").weekday).toBe(0);
    expect(localParts(Date.UTC(2026, 11, 6, 12), "Europe/Warsaw").weekday).toBe(6);
  });
});

describe("SEB-509", () => {
  it("UTC15 (no sign) is not a literal offset; falls back, assumed", () => {
    expect(resolveOffset("UTC15", "Europe/Warsaw", JAN)).toEqual({ offsetMin: 60, assumed: true });
  });

  it("half-hour DST switch (St John's, 8.03.2026 at 05:30 UTC) gives the right local hour", () => {
    // 05:45 UTC is 03:15 NDT (UTC−2:30), not 02:15 NST.
    expect(localParts(Date.UTC(2026, 2, 8, 5, 45), "America/St_Johns").hour).toBe(3);
    expect(localParts(Date.UTC(2026, 2, 8, 5, 15), "America/St_Johns").hour).toBe(1);
  });
});
