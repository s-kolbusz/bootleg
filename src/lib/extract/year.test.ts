import { describe, expect, it } from "vitest";
import { pickSummaryYear } from "./year";

describe("pickSummaryYear", () => {
  it("the latest year, unless it has under 2 months and the previous has 50+ plays", () => {
    expect(pickSummaryYear({ 2025: 12, 2026: 1 }, { 2025: 900, 2026: 40 }, 2026)).toBe(2025);
    expect(pickSummaryYear({ 2026: 11 }, { 2026: 16000 }, 2026)).toBe(2026);
    expect(pickSummaryYear({ 2025: 12, 2026: 1 }, { 2025: 49, 2026: 40 }, 2026)).toBe(2026);
    expect(pickSummaryYear({ 2025: 12, 2026: 2 }, { 2025: 900, 2026: 60 }, 2026)).toBe(2026);
  });

  it("a latest year under 50 plays falls back to a previous year with 50+ (as the old detectYear did)", () => {
    expect(pickSummaryYear({ 2026: 12, 2027: 2 }, { 2026: 3000, 2027: 40 }, 2027)).toBe(2026);
    expect(pickSummaryYear({ 2026: 12, 2027: 3 }, { 2026: 30, 2027: 40 }, 2027)).toBe(2027);
  });
});
