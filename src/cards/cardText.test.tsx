/**
 * The text of every card for the gallery profile `j-history`, in PL and EN and
 * both tones. The snapshot was taken before the text pool existed (SEB-525), so
 * with an empty pool every card must still say exactly what it said then.
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { galleryDataset } from "../lib/__fixtures__/gallery";
import { CARD_COPY, chooseCopy, type CopyVariant } from "../lib/cards/copyPool";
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

describe("pool texts on the cards", () => {
  const data = galleryDataset("j-history");
  const cases = LANGS.flatMap((lang) => TONES.map((tone) => ({ lang, tone })));

  it("the shipped (empty) pool changes no card", () => {
    for (const { lang, tone } of cases) {
      const copy = chooseCopy(data, lang, tone, STORY_ORDER);
      for (const id of STORY_ORDER) {
        expect(cardText(id, data, lang, { isExport: true, tone, copy }), id).toBe(cardText(id, data, lang, { isExport: true, tone }));
      }
    }
  });

  it("every slot of every middle card shows its pool text, and nothing else on the card changes", () => {
    const pool: CopyVariant[] = MIDDLE_CARDS.flatMap((card) =>
      Object.keys(CARD_COPY[card].slots).map((slot) => ({ card, slot, tone: "both" as const, when: {}, weight: 1, text: `Pool text of ${card}, ${slot}` }))
    );
    for (const { lang, tone } of cases) {
      const copy = chooseCopy(data, lang, tone, STORY_ORDER, pool);
      for (const id of STORY_ORDER) {
        const own = cardText(id, data, lang, { isExport: true, tone }).split("\n");
        const lines = cardText(id, data, lang, { isExport: true, tone, copy }).split("\n");
        const slots = Object.keys(CARD_COPY[id]?.slots ?? {});
        for (const slot of slots) expect(lines, `${id} ${lang} ${tone}`).toContain(`Pool text of ${id}, ${slot}`);
        // the same number of lines, and exactly one differs per slot
        expect(lines).toHaveLength(own.length);
        expect(lines.filter((line, i) => line !== own[i])).toHaveLength(slots.length);
      }
    }
  });
});
