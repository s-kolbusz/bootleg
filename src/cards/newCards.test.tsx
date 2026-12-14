import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { syntheticDataset } from "../lib/__fixtures__/dataset";
import { NEW_CARDS } from "../lib/cards/pool";
import { resolveSlidePalette } from "../theme/colorways";
import type { WrappedDataset } from "../types/wrapped";
import { renderSlideContent } from "./slideRegistry";

const LONG_TITLE = "Everything I Never Said to You at the Last Station (Acoustic Version)";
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
  const months = [3, 2, 4, 1, 2, 5, 3, 0, 2, 6, 1, 2];
  d.first_track = {
    title: LONG_TITLE,
    artist: LONG,
    cover: null,
    date: "2026-01-01",
    time: "03:07",
    later_plays: 31,
    last_play: "2026-11-20",
    by_month: months,
    artist_plays: 210,
    artist_rank: 4,
    first_day: [
      { title: LONG_TITLE, artist: LONG, time: "03:07" },
      { title: "Fog", artist: "Kizo", time: "03:11" },
      { title: "Anthem", artist: "Kizo", time: "03:15" },
      { title: "Tide", artist: "Moss Choir", time: "03:19" },
    ],
    first_day_plays: 23,
  };
  d.top_guest = {
    guest_plays: 140,
    guest_share_pct: 9,
    guests: [
      {
        name: "Gibbs Marlowe",
        image: null,
        plays: 50,
        tracks: 6,
        hosts: [{ name: LONG, image: null, plays: 30 }, { name: "Kizo", image: null, plays: 20 }],
        host_count: 2,
        top_tracks: [{ title: LONG_TITLE, artist: LONG, plays: 30 }, { title: "Fog", artist: "Kizo", plays: 20 }],
        own_plays: 0,
      },
      { name: "Moss Choir", image: null, plays: 22, tracks: 3, hosts: [], host_count: 1, top_tracks: [], own_plays: 40 },
    ],
  };
  d.year_long_track = {
    title: "Wendy Harbor",
    artist: "Pale Lanterns",
    cover: null,
    months: 11,
    plays: 31,
    by_month: months,
    months_in_year: 12,
    first_play: "2026-01-04",
    last_play: "2026-12-02",
    longest_streak: 7,
    runners: [{ title: LONG_TITLE, artist: LONG, cover: null, months: 9, plays: 80, by_month: months }],
  };
  d.long_forms = {
    count: 14,
    distinct: 6,
    minutes: 870,
    items: [
      { title: "Boiler Room Berlin DJ Set", artist: "Kobold Signal", channel: "Boiler Room", length_min: 62, plays: 4, listened_min: 230 },
      { title: LONG_TITLE, artist: LONG, channel: "The Extraordinarily Long Channel Name Official", length_min: 135, plays: 1, listened_min: 60 },
    ].map((x) => ({ ...x, last_day: "2026-05-01" })),
    top_channel: { name: "Boiler Room", plays: 7 },
    by_month: months,
  };
  d.searched = {
    count: 31,
    distinct_artists: 9,
    artists: [
      { name: "Zalia Thorn", image: null, searches: 12, track: LONG_TITLE, plays: 140, last_search: "2026-10-02" },
      { name: LONG, image: null, searches: 5, track: LONG_TITLE, plays: 60, last_search: "2026-09-02" },
    ],
    by_month: months,
    busiest_day: { date: "2026-06-14", count: 4 },
  };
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
    "first-track": "03:07",
    "top-guest": "Gibbs Marlowe",
    "year-long-track": "Wendy Harbor",
    "long-forms": "Boiler Room Berlin DJ Set",
    searched: "Zalia Thorn",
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

describe("batch 2 cards", () => {
  it("year-long-track: shows presence in months, and nods to card 08 when it is its #1 track", () => {
    const d = withNewCards();
    const plain = render("year-long-track", d, "classic", "en");
    expect(plain).toContain("11");
    expect(plain).toContain("/12");
    expect(plain).not.toContain("your #1");
    const same = withNewCards();
    same.top_tracks[0] = { ...same.top_tracks[0], title: "wendy harbor", artist: "Pale Lanterns" };
    for (const tone of ["classic", "roast"] as const) expect(render("year-long-track", same, tone, "en").toLowerCase()).toContain("your #1");
    // it still renders (spec ch. 9: the card shows anyway)
    expect(render("year-long-track", same, "classic", "en")).toContain("Wendy Harbor");
  });

  it("first-track: the time, the date and the day's first plays; says so when it never came back", () => {
    const d = withNewCards();
    const html = render("first-track", d, "classic", "en");
    expect(html).toContain("03:07");
    expect(html).toContain("03:19");
    expect(html).toContain("+31");
    d.first_track = { ...d.first_track!, later_plays: 0, first_day: d.first_track!.first_day.slice(0, 1) };
    const once = render("first-track", d, "classic", "en");
    expect(once).toContain("Played once to open 2026");
    expect(once).not.toContain("Last play");
  });

  it("long-forms: each set with its channel and length", () => {
    const html = render("long-forms", withNewCards(), "classic", "en");
    expect(html).toContain("Boiler Room");
    expect(html).toContain("1:02");
    expect(html).toContain("2:15");
    expect(html).toContain("14.5");
  });

  it("top-guest: plays as a guest, the hosts and the guest spots", () => {
    const html = render("top-guest", withNewCards(), "classic", "en");
    expect(html).toContain("feat.");
    expect(html).toContain("with Kizo");
    expect(html).toContain("Moss Choir");
  });

  it("searched: the searched name, the track played after and the other artists", () => {
    const html = render("searched", withNewCards(), "classic", "en");
    expect(html).toContain("Zalia Thorn");
    expect(html).toContain("12×");
    expect(html).toContain("Everything I Never Said");
    expect(html).toContain("31");
  });
});

describe("batch 2 review fixes", () => {
  it("year-long-track: no claim of being the only one when a runner-up has as many months", () => {
    const d = withNewCards();
    expect(render("year-long-track", d, "classic", "en")).toContain("no other came back in as many months");
    d.year_long_track = { ...d.year_long_track!, runners: [{ ...d.year_long_track!.runners[0], months: 11 }] };
    const tied = render("year-long-track", d, "classic", "en");
    expect(tied).not.toContain("no other");
    expect(tied).toContain("11 of your 12 months");
  });

  it("first-track, never replayed and alone that day: no +0 tile, what came next instead", () => {
    const d = withNewCards();
    d.first_track = {
      ...d.first_track!,
      later_plays: 0,
      first_day: d.first_track!.first_day.slice(0, 1),
      first_day_plays: 1,
      by_month: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      next_play: { title: "Fog", artist: "Kizo", date: "2026-01-05", time: "18:02" },
      artist_next: { title: "Second Wind", date: "2026-02-10", time: "21:30" },
      artist_by_month: [1, 4, 0, 2, 0, 0, 9, 0, 0, 0, 3, 0],
    };
    const html = render("first-track", d, "classic", "en");
    expect(html).not.toContain("+0");
    expect(html).toContain("Second Wind");
    expect(html).toContain("Fog");
    expect(html).toContain(">4<"); // 4 days until the next play
    expect(html).toContain("210"); // the artist's plays in the year
    expect(html).not.toContain("undefined");
  });

  it("first-track: the months tile says months with a play, and the rank tile goes when there is no rank", () => {
    const d = withNewCards();
    const html = render("first-track", d, "classic", "en");
    expect(html).toContain("a play in 11 months");
    expect(html).not.toContain("back in");
    expect(html).toContain("#4");
    d.first_track = { ...d.first_track!, artist_rank: null };
    expect(html).toContain("among your artists");
    expect(render("first-track", d, "classic", "en")).not.toContain("among your artists");
  });

  it("top-guest: a guest spot shows its own host photo", () => {
    const d = withNewCards();
    d.top_guest!.guests[0].top_tracks = [{ title: "Deep Cut", artist: "Fourth Host", plays: 3, image: "https://img/fourth.jpg" }];
    expect(render("top-guest", d, "classic", "en")).toContain("https://img/fourth.jpg");
  });
});
