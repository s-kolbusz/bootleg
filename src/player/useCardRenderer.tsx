import { useCallback, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { renderSlideContent } from "../cards/slideRegistry";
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
  slideIds: string[];
}

const MAX_CACHE = 30;

/**
 * Renders cards to PNG off-screen (unscaled StoryCanvas, exactly as before) and
 * caches the result per slide + palette + language + tone + format. Pre-rendering
 * the current card means navigator.share() can run inside the click itself.
 */
export function useCardRenderer({ data, colorwayId, lang, tone, filePrefix, slideIds }: Opts) {
  const [job, setJob] = useState<{ idx: number; format: ExportFormat } | null>(null);
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const cache = useRef(new Map<string, RenderedCard>());
  const [version, setVersion] = useState(0);

  const keyOf = useCallback(
    (idx: number, format: ExportFormat) => `${data.meta.generated_at}|${idx}|${colorwayId}|${lang}|${tone}|${format}`,
    [data, colorwayId, lang, tone]
  );

  const peek = useCallback((idx: number, format: ExportFormat) => cache.current.get(keyOf(idx, format)) ?? null, [keyOf]);

  const render = useCallback(
    (idx: number, format: ExportFormat): Promise<RenderedCard> => {
      const key = keyOf(idx, format);
      const hit = cache.current.get(key);
      if (hit) return Promise.resolve(hit);
      const run = async () => {
        const again = cache.current.get(key);
        if (again) return again;
        flushSync(() => setJob({ idx, format }));
        await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        const node = nodeRef.current;
        if (!node) throw new Error("export-stage-missing");
        const { renderStoryElementToPngDataUrl, dataUrlToBlob } = await import("../lib/exportStory");
        const height = format === "carousel" ? 1350 : 1920;
        const dataUrl = await renderStoryElementToPngDataUrl(node, { width: 1080, height });
        const blob = await dataUrlToBlob(dataUrl);
        const num = String(idx + 1).padStart(2, "0");
        const file = new File([blob], `${filePrefix}-${num}-${slideIds[idx]}-${lang}-${format === "carousel" ? "4x5" : "9x16"}.png`, {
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
    [keyOf, filePrefix, slideIds, lang]
  );

  const content = useMemo(() => {
    if (!job) return null;
    const theme = resolveSlidePalette(colorwayId, job.idx);
    const slide = renderSlideContent(job.idx, data, theme, lang, { isExport: true, tone });
    return (
      <StoryCanvas
        theme={theme}
        lang={lang}
        slideIndex={job.idx}
        totalSlides={12}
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
