/**
 * The text of every card for the gallery profile `j-history`, in PL and EN and
 * both tones. The snapshot was taken before the text pool existed (SEB-525), so
 * with an empty pool every card must still say exactly what it said then.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { STORY_ORDER } from "../lib/cards/pool";
import { refreshDatasetCopy } from "../lib/takeout/copy";
import { resolveSlidePalette } from "../theme/colorways";
import type { Lang, Tone, WrappedDataset } from "../types/wrapped";
import { renderSlideContent } from "./slideRegistry";

type Options = Parameters<typeof renderSlideContent>[5];

export function galleryDataset(id: string): WrappedDataset {
  return refreshDatasetCopy(JSON.parse(readFileSync(`public/gallery/${id}.json`, "utf8")) as WrappedDataset);
}

/** The card's text nodes, one per line (markup, classes and styles left out). */
export function cardText(cardId: string, data: WrappedDataset, lang: Lang, options: Options): string {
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
