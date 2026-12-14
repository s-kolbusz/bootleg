/**
 * The text of every card for the gallery profile `j-history`, in PL and EN and
 * both tones. The snapshot was taken before the text pool existed (SEB-525), so
 * with an empty pool every card must still say exactly what it said then.
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { galleryCases, galleryDataset } from "../lib/__fixtures__/gallery";
import { CARD_COPY, cardFacts, chooseCopy, type CopyVariant } from "../lib/cards/copyPool";
import { MIDDLE_CARDS, STORY_ORDER } from "../lib/cards/pool";
import { resolveSlidePalette } from "../theme/colorways";
import type { Lang, Tone, WrappedDataset } from "../types/wrapped";
import { renderSlideContent } from "./slideRegistry";

type Options = Parameters<typeof renderSlideContent>[5];

/** The card's text nodes, one per line (markup, classes and styles left out). */
function cardText(cardId: string, data: WrappedDataset, lang: Lang, options: Options): string {
  const position = STORY_ORDER.indexOf(cardId);
  const { content } = renderSlideContent(cardId, position, data, resolveSlidePalette("wrapped-mix", position), lang, options);
  return renderToStaticMarkup(<>{content}</>)
    .replace(/<[^>]+>/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

const LANGS: Lang[] = ["pl", "en"];
const TONES: Tone[] = ["classic", "roast"];

describe("card text of the gallery profile j-history", () => {
  const data = galleryDataset("j-history");

  for (const lang of LANGS) {
    for (const tone of TONES) {
      it(`all 22 cards, ${lang}, ${tone}`, () => {
        expect(STORY_ORDER).toHaveLength(22);
        const all = STORY_ORDER.map((id) => `## ${id}\n${cardText(id, data, lang, { isExport: true, tone })}`);
        // the quiz face of the top-artist card (the player before a pick)
        all.push(`## top-artist (quiz)\n${cardText("top-artist", data, lang, { isExport: false, quizPicked: null, tone })}`);
        expect(all.join("\n\n")).toMatchSnapshot();
      });
    }
  }
});

/** One marker variant for every slot of every middle card. */
const MARKERS: CopyVariant[] = MIDDLE_CARDS.flatMap((card) =>
  Object.keys(CARD_COPY[card].slots).map((slot) => ({ card, slot, tone: "both" as const, when: {}, weight: 1, text: `Pool text of ${card}, ${slot}` }))
);

/** The card's own text in each of its slots: the lines a marker pool replaces. A card with nothing to show gives {}. */
function ownSlotText(id: string, data: WrappedDataset, lang: Lang, tone: Tone): Record<string, string> {
  const copy = chooseCopy(data, lang, tone, STORY_ORDER, MARKERS);
  const own = cardText(id, data, lang, { isExport: true, tone }).split("\n");
  const marked = cardText(id, data, lang, { isExport: true, tone, copy }).split("\n");
  expect(marked).toHaveLength(own.length);
  const out: Record<string, string> = {};
  for (const slot of Object.keys(CARD_COPY[id]?.slots ?? {})) {
    const at = marked.indexOf(`Pool text of ${id}, ${slot}`);
    if (at >= 0) out[slot] = own[at];
  }
  // nothing but the slots changed
  expect(marked.filter((line, i) => line !== own[i])).toHaveLength(Object.keys(out).length);
  return out;
}

describe("the cards' own text in every slot, for every gallery profile", () => {
  const cases = galleryCases();

  it("covers every profile of the gallery and both sides of the branches j-history leaves out", () => {
    expect(cases.length).toBeGreaterThanOrEqual(12);
    const flags = (name: "sameAsCard08" | "sameAsCard09" | "sameAsCard11" | "guestOnly" | "tied" | "shortSession" | "hasSession" | "replayed" | "silent" | "firstYear", card: string) =>
      new Set(cases.map((c) => cardFacts(card, c.data, "pl")?.[name]).filter((x) => typeof x === "boolean"));
    expect(flags("sameAsCard08", "year-long-track").size).toBe(2);
    expect(flags("sameAsCard09", "loop-of-year").size).toBe(2);
    expect(flags("sameAsCard11", "most-loyal").size).toBe(2);
    expect(flags("guestOnly", "top-guest").size).toBe(2);
    expect(flags("tied", "year-long-track").size).toBe(2);
    expect(flags("shortSession", "obsessions").size).toBe(2);
    expect(flags("hasSession", "obsessions").size).toBe(2);
    expect(flags("replayed", "first-track").size).toBe(2);
    expect(flags("silent", "drop").size).toBe(2);
    expect(flags("firstYear", "discoveries").size).toBe(2);
    expect(new Set(cases.map((c) => c.data.veteran_artists.length > 0)).size).toBe(2);
  });

  for (const { id, data } of cases) {
    it(id, () => {
      const lines: string[] = [];
      for (const lang of LANGS) {
        for (const tone of TONES) {
          for (const card of MIDDLE_CARDS) {
            for (const [slot, text] of Object.entries(ownSlotText(card, data, lang, tone))) lines.push(`${lang} ${tone} ${card} ${slot}: ${text}`);
          }
        }
      }
      expect(lines.join("\n")).toMatchSnapshot();
    });

    it(`${id}: an empty pool changes no card`, () => {
      for (const lang of LANGS) {
        for (const tone of TONES) {
          const copy = chooseCopy(data, lang, tone, STORY_ORDER, []);
          for (const card of STORY_ORDER) {
            expect(cardText(card, data, lang, { isExport: true, tone, copy }), card).toBe(cardText(card, data, lang, { isExport: true, tone }));
          }
        }
      }
    });
  }
});

describe("pool texts on the cards", () => {
  const data = galleryDataset("j-history");

  it("every slot of every middle card of j-history shows its pool text", () => {
    for (const lang of LANGS) {
      for (const tone of TONES) {
        for (const id of MIDDLE_CARDS) {
          expect(Object.keys(ownSlotText(id, data, lang, tone)), `${id} ${lang} ${tone}`).toEqual(Object.keys(CARD_COPY[id].slots));
        }
      }
    }
  });
});
