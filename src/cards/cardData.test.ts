import { describe, expect, it } from "vitest";
import { syntheticDataset } from "../lib/__fixtures__/dataset";
import { loopMatchesCard09, loyalMatchesCard11 } from "./cardData";

describe("new cards vs the existing ones (spec etap 3, ch. 9)", () => {
  it("loop of the year matches card 09's loop by artist and title", () => {
    const d = syntheticDataset();
    d.obsessions.detected_loops = [];
    d.obsessions.longest_loop = { title: "Fog", artist: "Kizo", consecutive_plays: 5, date: "2026-02-01", cover: null };
    d.loop_of_year = { title: "fog", artist: "Kizo", cover: null, extra_plays: 9, loop_days: 4, best_day: "2026-02-01", best_day_extra: 4, loop_dates: ["2026-02-01", "2026-03-14"] };
    expect(loopMatchesCard09(d)).toBe(true);
    d.loop_of_year = { ...d.loop_of_year, title: "Other" };
    expect(loopMatchesCard09(d)).toBe(false);
    d.loop_of_year = null;
    expect(loopMatchesCard09(d)).toBe(false);
  });

  it("most loyal matches card 11's first veteran", () => {
    const d = syntheticDataset();
    const vet = { ...d.top_artists[0], name: "Kizo" };
    d.veteran_artists = [vet];
    d.most_loyal = { months_with_data: 30, artists: [{ name: "Kizo", image: null, months: 25, plays: 400, by_year: [] }] };
    expect(loyalMatchesCard11(d)).toBe(true);
    d.veteran_artists = [];
    expect(loyalMatchesCard11(d)).toBe(false);
  });
});
