import { describe, expect, it } from "vitest";
import { GALLERY_PROFILES } from "../__fixtures__/galleryProfiles";
import { makeHtml, makeProfilePlays } from "../__fixtures__/synthetic";
import { computeArchetype } from "./archetype";
import { TakeoutEngine } from "./engine";
import type { NamedBlob } from "./zip";

/** Same path as scripts/gallery/build-datasets.ts: synthetic history -> real parsing core. */
async function archetypeOf(id: string): Promise<string | undefined> {
  const { profile, extra = [] } = GALLERY_PROFILES[id];
  const html = makeHtml([...extra.flatMap((x) => makeProfilePlays(x)), ...makeProfilePlays(profile)]);
  const blob = new Blob([html]);
  const file: NamedBlob = { name: "watch-history.html", size: blob.size, slice: (a?: number, b?: number) => blob.slice(a, b) };
  const { dataset } = await new TakeoutEngine().parse([file]);
  return dataset.listening_personality.archetype_id;
}

describe("archetypes of the gallery profiles", () => {
  // Before the recalibration loop_hermit won for six of these seven.
  const expected: Record<string, string> = {
    "a-light": "aux_dictator", // 272 plays, 97.5% played through: too few plays for a "loop machine"
    "b-us-pop": "free_agent", // 285 artists, top 10 = 51%: no extreme trait, so the neutral fallback
    "c-heavy": "nonstop_marathoner", // 4.9 h a day, 107-day streak
    "d-first-year": "loop_hermit", // ten artists carry 76% of the plays
    "e-loop": "loop_hermit", // four artists, one track on repeat
    "f-night-owl": "night_owl_overthinker", // 69% of plays between 23:00 and 05:00
  };

  for (const [id, archetype] of Object.entries(expected)) {
    it(`${id} -> ${archetype}`, async () => {
      expect(await archetypeOf(id)).toBe(archetype);
    }, 30000);
  }

  it("g, the author's demo (4,656 artists, 61% played once) stays serial_ghoster", () => {
    const g = computeArchetype({
      uniqueArtists: 4656,
      validPlays: 16835,
      ghostingPct: 61,
      top10SharePct: 16.4,
      lateNightSharePct: 8.9,
      morningSharePct: 15.1,
      skipRatePct: 6.9,
      avgHoursPerDay: 3,
      streakDays: 45,
      nocturnalPct: 56,
    });
    expect(g.archetype_id).toBe("serial_ghoster");
  });

  it("does not call a broad, unconcentrated listener a loop hermit", () => {
    const p = { uniqueArtists: 300, validPlays: 5000, ghostingPct: 10, top10SharePct: 45, lateNightSharePct: 8, morningSharePct: 20, skipRatePct: 6, avgHoursPerDay: 1.2, streakDays: 10, nocturnalPct: 30 };
    expect(computeArchetype(p).archetype_id).not.toBe("loop_hermit");
    expect(computeArchetype({ ...p, uniqueArtists: 8, top10SharePct: 100 }).archetype_id).toBe("loop_hermit");
  });
});
