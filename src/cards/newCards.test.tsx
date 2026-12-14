import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { syntheticDataset } from "../lib/__fixtures__/dataset";
import { NEW_CARDS } from "../lib/cards/pool";
import { resolveSlidePalette } from "../theme/colorways";
import type { WrappedDataset } from "../types/wrapped";
import { renderSlideContent } from "./slideRegistry";

const LONG = "The Extraordinarily Long-Named Midnight Orchestra of Somewhere Far Away";

function withNewCards(): WrappedDataset {
  const d = syntheticDataset();
  const a = (name: string, prev_plays: number, plays: number) => ({
    name,
    image: null,
    prev_plays,
    plays,
    by_month: { prev: Array.from({ length: 12 }, (_, i) => Math.round(prev_plays / 12) + (i % 3)), now: Array.from({ length: 12 }, (_, i) => Math.round((plays * (i + 1)) / 78)) },
  });
  d.most_loyal = {
    months_with_data: 62,
    artists: [
      { name: LONG, image: null, months: 48, plays: 853, by_year: [2022, 2023, 2024, 2025, 2026].map((year, i) => ({ year, plays: 100 + i * 50 })) },
      { name: "Moss Choir", image: null, months: 46, plays: 599, by_year: [] },
      { name: "Kizo", image: null, months: 30, plays: 500, by_year: [] },
    ],
  };
  d.loop_of_year = { title: "Glass Hours (Extended Version)", artist: "Nova Fjord", cover: null, extra_plays: 41, loop_days: 9, best_day: "2026-03-14", best_day_extra: 12, loop_dates: ["2026-02-01", "2026-03-14"] };
  d.comebacks = [
    { name: "Velvet Kettle", image: null, returns: 6, longest_gap_days: 63, longest_gap_return: "2026-05-03", plays: 140, return_dates: ["2026-02-01", "2026-05-03"] },
    { name: "Kizo", image: null, returns: 4, longest_gap_days: 20, longest_gap_return: "2026-02-01", plays: 90, return_dates: ["2026-02-01", "2026-05-03"] },
  ];
  d.rise = { previous_year: true, months: { prev: 12, now: 12 }, artists: [a("Juniper Static", 130, 772), a("Kizo", 40, 300)] };
  d.drop = { previous_year: true, months: { prev: 12, now: 12 }, artists: [a("Glass Harbor", 80, 10), a("Moss Choir", 254, 0)] };
  return d;
}

const render = (id: string, d: WrappedDataset, tone: "classic" | "roast", lang: "pl" | "en") =>
  renderToStaticMarkup(<>{renderSlideContent(id, 3, d, resolveSlidePalette("solar-cream", 3), lang, { tone, isExport: true }).content}</>);

describe("new cards render", () => {
  const d = withNewCards();
  const names: Record<string, string> = {
    "loop-of-year": "Glass Hours",
    comebacks: "Velvet Kettle",
    rise: "Juniper Static",
    drop: "Glass Harbor",
    "most-loyal": "Midnight Orchestra",
  };

  for (const id of NEW_CARDS) {
    it(`${id}: both tones and languages, with its own content (not the summary card)`, () => {
      for (const tone of ["classic", "roast"] as const) {
        for (const lang of ["pl", "en"] as const) {
          const html = render(id, d, tone, lang);
          expect(html).toContain(names[id]);
          expect(html).not.toContain("undefined");
          expect(html).not.toContain("NaN");
        }
      }
    });

    it(`${id}: renders nothing without its data`, () => {
      expect(render(id, syntheticDataset(), "roast", "en")).toBe("");
    });
  }

  it("loop-of-year leads with the days on loop when it is card 09's track", () => {
    const same = withNewCards();
    same.obsessions.detected_loops = [];
    same.obsessions.longest_loop = { title: "Glass Hours (Extended Version)", artist: "Nova Fjord", consecutive_plays: 6, date: "2026-03-14", cover: null };
    const html = render("loop-of-year", same, "classic", "en");
    expect(html).toContain("days on loop");
    expect(html).not.toContain("BEST DAY");
    expect(render("loop-of-year", withNewCards(), "classic", "en")).toContain("BEST DAY");
  });
});

describe("comebacks card", () => {
  it("leads with the longest break; the number of returns comes second", () => {
    const html = render("comebacks", withNewCards(), "classic", "en");
    const hero = html.indexOf(">63<");
    const returns = html.indexOf(">6×<");
    expect(hero).toBeGreaterThan(-1);
    expect(returns).toBeGreaterThan(hero);
  });
});
