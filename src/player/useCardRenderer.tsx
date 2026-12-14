import { useCallback, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { renderSlideContent } from "../cards/slideRegistry";
import type { CopyChoice } from "../lib/cards/copyPool";
import { StoryCanvas } from "../components/StoryCanvas";
import { resolveSlidePalette } from "../theme/colorways";
import type { ColorwayId, ExportFormat, Lang, Tone, WrappedDataset } from "../types/wrapped";

export interface RenderedCard {
  dataUrl: string;
  file: File;
}

interface Opts {
  data: WrappedDataset;
  colorwayId: ColorwayId;
  lang: Lang;
  tone: Tone;
  filePrefix: string;
  /** The cards being shown, in order: a position in this list is what `render` takes. */
  cardIds: string[];
  /** The pool texts of this result (`chooseCopy` over `cardIds`). */
  copy?: CopyChoice;
}

const MAX_CACHE = 30;

/**
 * Renders cards to PNG off-screen (unscaled StoryCanvas, exactly as before) and
 * caches the result per card + position + palette + language + tone + format. Pre-rendering
 * the current card means navigator.share() can run inside the click itself.
 */
export function useCardRenderer({ data, colorwayId, lang, tone, filePrefix, cardIds, copy }: Opts) {
  const [job, setJob] = useState<{ idx: number; cardId: string; total: number; format: ExportFormat } | null>(null);
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const cache = useRef(new Map<string, RenderedCard>());
  const [version, setVersion] = useState(0);

  // The position sets the palette and the "03 / 09" counter, so the key has the card, its position and the total.
  // A pool text depends on the other cards of the result, so the key has the card's pool texts too.
  const keyOf = useCallback(
    (idx: number, format: ExportFormat) =>
      `${data.meta.generated_at}|${cardIds[idx]}|${idx}/${cardIds.length}|${colorwayId}|${lang}|${tone}|${format}|${JSON.stringify(copy?.[cardIds[idx]] ?? {})}`,
    [data, cardIds, colorwayId, lang, tone, copy]
  );

  const peek = useCallback((idx: number, format: ExportFormat) => cache.current.get(keyOf(idx, format)) ?? null, [keyOf]);

  const render = useCallback(
    (idx: number, format: ExportFormat): Promise<RenderedCard> => {
      const key = keyOf(idx, format);
      const hit = cache.current.get(key);
      if (hit) return Promise.resolve(hit);
      const cardId = cardIds[idx];
      const total = cardIds.length;
      const run = async () => {
        const again = cache.current.get(key);
        if (again) return again;
        flushSync(() => setJob({ idx, cardId, total, format }));
        await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        const node = nodeRef.current;
        if (!node) throw new Error("export-stage-missing");
        const { renderStoryElementToPngDataUrl, dataUrlToBlob } = await import("../lib/exportStory");
        const height = format === "carousel" ? 1350 : 1920;
        const dataUrl = await renderStoryElementToPngDataUrl(node, { width: 1080, height });
        const blob = await dataUrlToBlob(dataUrl);
        const num = String(idx + 1).padStart(2, "0");
        const file = new File([blob], `${filePrefix}-${num}-${cardId}-${lang}-${format === "carousel" ? "4x5" : "9x16"}.png`, {
          type: "image/png",
        });
        const out = { dataUrl, file };
        cache.current.set(key, out);
        if (cache.current.size > MAX_CACHE) cache.current.delete(cache.current.keys().next().value!);
        setVersion((v) => v + 1);
        return out;
      };
      const p = queue.current.then(run, run);
      queue.current = p.catch(() => undefined);
      return p;
    },
    [keyOf, filePrefix, cardIds, lang]
  );

  const content = useMemo(() => {
    if (!job) return null;
    const theme = resolveSlidePalette(colorwayId, job.idx);
    const slide = renderSlideContent(job.cardId, job.idx, data, theme, lang, { isExport: true, tone, copy });
    return (
      <StoryCanvas
        theme={theme}
        lang={lang}
        slideIndex={job.idx}
        totalSlides={job.total}
        backdrop={slide.backdrop}
        format={job.format}
        year={data.meta.year}
      >
        {slide.content}
      </StoryCanvas>
    );
  }, [job, data, colorwayId, lang, tone]);

  const height = job?.format === "carousel" ? 1350 : 1920;
  const stage = (
    <div
      aria-hidden="true"
      style={{ position: "fixed", left: -99999, top: 0, width: 1080, height, pointerEvents: "none", zIndex: -1 }}
    >
      <div ref={nodeRef} style={{ width: 1080, height }}>
        {content}
      </div>
    </div>
  );

  return { render, peek, stage, version };
}
