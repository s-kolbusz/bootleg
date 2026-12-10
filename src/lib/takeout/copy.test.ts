import { describe, expect, it } from "vitest";
import type { WrappedDataset } from "../../types/wrapped";
import { getPersonalityRoast } from "../roastCopy";
import { ARCHETYPE_COPY } from "./archetype";
import { buildFlags, refreshDatasetCopy, seasonIntensities, seasonTitle, type FlagInputs } from "./copy";

/** The parts of a dataset the refresh reads, shaped like the bundled demo (old copy included). */
function demoLike(): WrappedDataset {
  return {
    overview: { one_play_artists: 2843, top10_artists_share_pct: 16.4, unique_artists: 4656, completion_rate_pct: 93.1 },
    competitive: { ghosting_pct: 61 },
    skip_insights: {
      most_skipped: [{ name: "Jeden Osiem L", raw_starts: 34, skips: 21, skip_rate_pct: 61.8, image: null }],
      no_skip_icons: [{ name: "LATIN MAFIA", raw_starts: 38, valid_plays: 38, skips: 0, completion_pct: 100, image: null }],
    },
    flags: {
      red_flag_pl: "Przewinąłeś Jeden Osiem L w 62% podejść (21/34). A 2 843 artystów? Jedna randka i cisza w eterze.",
      red_flag_en: "OLD RED",
      green_flag_pl: "93,1% numerów gra u Ciebie ponad 30 s bez nerwowego „dalej”. Przy LATIN MAFIA nie pękłeś ani razu (38/38).",
      green_flag_en: "OLD GREEN",
    },
    listening_personality: { code: "ENLM", archetype_id: "serial_ghoster", pl: { title: "OLD", tagline: "OLD" }, en: { title: "OLD", tagline: "OLD" }, axes: [] },
    eras: [
      { id: "era_1", months_pl: "Sty–Kwi", months_en: "Jan - Apr", title_pl: "Zimowy rozruch · Słuchawki na mrozie", title_en: "OLD 1", plays: 3833 },
      { id: "era_2", months_pl: "Maj–Sie", months_en: "May - Aug", title_pl: "Letnie przegrzanie · Pełen gaz", title_en: "OLD 2", plays: 8050 },
      { id: "era_3", months_pl: "Wrz–Gru", months_en: "Sep - Dec", title_pl: "Jesienny tryb nocny · Finisz roku", title_en: "OLD 3", plays: 4952 },
    ],
  } as unknown as WrappedDataset;
}

const flagInputs = (over: Partial<FlagInputs> = {}): FlagInputs => ({
  mostSkipped: null,
  noSkipTop: null,
  onePlayArtists: 0,
  ghostingPct: 0,
  top10SharePct: 50,
  uniqueArtists: 200,
  completionRatePct: 94,
  ...over,
});

describe("refreshDatasetCopy", () => {
  it("keeps no stored flag text: flags are recomputed from the stored numbers", () => {
    const before = demoLike();
    const after = refreshDatasetCopy(before);
    for (const key of ["red_flag_pl", "red_flag_en", "green_flag_pl", "green_flag_en"] as const) {
      expect(after.flags[key]).not.toBe(before.flags[key]);
    }
    const all = Object.values(after.flags).join(" ");
    expect(all).not.toMatch(/Przewinąłeś|pękłeś|OLD/);
    expect(after.flags).toEqual(
      buildFlags({
        mostSkipped: before.skip_insights.most_skipped[0],
        noSkipTop: before.skip_insights.no_skip_icons[0],
        onePlayArtists: 2843,
        ghostingPct: 61,
        top10SharePct: 16.4,
        uniqueArtists: 4656,
        completionRatePct: 93.1,
      })
    );
    expect(after.flags.red_flag_en).toContain("Jeden Osiem L 62%");
    expect(after.flags.green_flag_en).toContain("LATIN MAFIA: zero skips (38/38)");
    // the input is not mutated
    expect(before.flags.red_flag_en).toBe("OLD RED");
  });

  it("replaces season titles by rank and the archetype by id", () => {
    const after = refreshDatasetCopy(demoLike());
    expect(after.eras.map((e) => e.title_en)).toEqual([
      seasonTitle(after.eras[0], "quiet").en,
      seasonTitle(after.eras[1], "peak").en,
      seasonTitle(after.eras[2], "middle").en,
    ]);
    expect(after.eras.map((e) => e.title_pl).join(" ")).not.toMatch(/Zimowy|Letnie|Jesienny/);
    expect(after.listening_personality.pl).toEqual(ARCHETYPE_COPY.serial_ghoster.pl);
    expect(after.listening_personality.en).toEqual(ARCHETYPE_COPY.serial_ghoster.en);
  });

  it("falls back to generic lines, never to stored text, when the skip numbers are missing", () => {
    const ds = demoLike();
    (ds as { skip_insights?: unknown }).skip_insights = undefined;
    ds.eras[0].id = "something_else";
    const after = refreshDatasetCopy(ds);
    expect(after.flags.red_flag_en).toBe("Played 2,843 artists once (61% of all artists). Zero second dates.");
    expect(after.flags.green_flag_en).toBe("93.1% of tracks clear 30 seconds.");
    expect(after.eras[0].title_pl).toBe("Sty–Kwi");
  });

  // The bundled demo is a link into another repository; where it is missing the test is skipped.
  const demoModule = Object.values(import.meta.glob<{ default: WrappedDataset }>("../../../data/wrapped-2026.json", { eager: true }))[0];
  it.skipIf(!demoModule)("cleans the bundled demo", () => {
    const demo = demoModule.default;
    const after = refreshDatasetCopy(demo);
    const text = [...Object.values(after.flags), ...after.eras.flatMap((e) => [e.title_pl, e.title_en])].join(" ");
    expect(text).not.toMatch(/Przewinąłeś|pękłeś|Zimowy rozruch|Letnie przegrzanie|Jesienny tryb/);
    expect(after.flags.red_flag_pl).not.toBe(demo.flags.red_flag_pl);
    expect(after.flags.green_flag_pl).not.toBe(demo.flags.green_flag_pl);
    expect(after.listening_personality.archetype_id).toBe("serial_ghoster");
  });
});

describe("buildFlags", () => {
  const skipped = (raw_starts: number, skips: number) => ({ name: "Kizo", raw_starts, skips, skip_rate_pct: Math.round((1000 * skips) / raw_starts) / 10, image: null });

  it("names the most skipped artist only with enough attempts and a real skip rate", () => {
    expect(buildFlags(flagInputs({ mostSkipped: skipped(34, 21) })).red_flag_en).toContain("You skipped Kizo 62%");
    // 3 of 44 (7%), 4 of 16 (25%, too few attempts), 5 of 280 (2%): not flags
    for (const ms of [skipped(44, 3), skipped(16, 4), skipped(280, 5)]) {
      expect(buildFlags(flagInputs({ mostSkipped: ms })).red_flag_en).not.toContain("Kizo");
    }
  });

  it("picks the next flag that is one: ghosting, a tiny circle, then the top-10 share", () => {
    expect(buildFlags(flagInputs({ onePlayArtists: 19, ghostingPct: 20 })).red_flag_en).toContain("Played 19 artists once");
    // 19 one-play artists out of 285 (7%) is not a habit
    expect(buildFlags(flagInputs({ onePlayArtists: 19, ghostingPct: 7 })).red_flag_en).toContain("Your top 10 took 50%");
    const tiny = buildFlags(flagInputs({ uniqueArtists: 4, top10SharePct: 100 }));
    expect(tiny.red_flag_en).toContain("4 artists");
    expect(tiny.red_flag_en).not.toContain("100%");
    expect(buildFlags(flagInputs({ uniqueArtists: 12, top10SharePct: 96.3 })).red_flag_en).not.toContain("96.3%");
  });
});

describe("roast red flag", () => {
  it("does not say the top 4 took 100% for a listener with four artists", () => {
    const ds = {
      top_artists: [{ name: "Ezra Vale" }],
      top_tracks: [{ title: "Paper Moon" }],
      overview: { one_play_artists: 0, brutal_skips_5s: 30, completion_rate_pct: 98, top10_artists_share_pct: 100, unique_artists: 4 },
    } as unknown as WrappedDataset;
    for (const lang of ["pl", "en"] as const) {
      const flag = getPersonalityRoast(ds, lang).redFlag;
      expect(flag).not.toContain("100");
      expect(flag).toContain("4");
    }
  });
});

describe("seasonIntensities", () => {
  it("ranks each season against the average season with listening", () => {
    expect(seasonIntensities([3833, 8050, 4952])).toEqual(["quiet", "peak", "middle"]);
    expect(seasonIntensities([1000, 1000, 1000])).toEqual(["middle", "middle", "middle"]);
    // first-year user who joined in August
    expect(seasonIntensities([0, 178, 1110])).toEqual(["quiet", "quiet", "peak"]);
    // a single season has nothing to rank against
    expect(seasonIntensities([0, 0, 500])).toEqual(["quiet", "quiet", "middle"]);
  });

  it("gives summer a quiet title when summer is the quietest season", () => {
    const era = { id: "era_2", months_pl: "Maj–Sie", months_en: "May - Aug" };
    expect(seasonTitle(era, "quiet").en).not.toBe(seasonTitle(era, "peak").en);
    expect(seasonTitle(era, "quiet").pl).not.toContain("Pełna moc");
    expect(seasonTitle(era, "peak").pl).toContain("Bez hamulców");
  });
});
