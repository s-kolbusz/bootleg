/**
 * Dev-only card gallery (`/#gallery`): every card for one synthetic dataset
 * (public/gallery, built by scripts/gallery/build-datasets.ts) × language ×
 * tone × colorway × format. Not part of the normal flow; main.tsx only loads
 * it in dev or in a build made with VITE_GALLERY=1.
 *
 * URL: #gallery?ds=a-light&lang=pl&tone=roast&cw=wrapped-mix&fmt=stories&quiz=0
 */
import { refreshDatasetCopy } from "../lib/takeout/copy";
import { useEffect, useMemo, useState } from "react";
import { renderSlideContent } from "../cards/slideRegistry";
import { chooseCopy } from "../lib/cards/copyPool";
import { STORY_ORDER } from "../lib/cards/pool";
import { StoryCanvas } from "../components/StoryCanvas";
import { COLORWAY_OPTIONS, resolveSlidePalette } from "../theme/colorways";
import type { ColorwayId, ExportFormat, Lang, Tone, WrappedDataset } from "../types/wrapped";

interface Entry {
  id: string;
  label: string;
  src?: string;
}

interface Params {
  ds: string;
  lang: Lang;
  tone: Tone;
  cw: ColorwayId;
  fmt: ExportFormat;
  quiz: boolean;
}

function readParams(): Params {
  const q = new URLSearchParams(window.location.hash.split("?")[1] || "");
  return {
    ds: q.get("ds") || "a-light",
    lang: q.get("lang") === "en" ? "en" : "pl",
    tone: q.get("tone") === "classic" ? "classic" : "roast",
    cw: (q.get("cw") as ColorwayId) || "wrapped-mix",
    fmt: q.get("fmt") === "carousel" ? "carousel" : "stories",
    quiz: q.get("quiz") === "1",
  };
}

function writeParams(p: Params) {
  const q = new URLSearchParams({ ds: p.ds, lang: p.lang, tone: p.tone, cw: p.cw, fmt: p.fmt, quiz: p.quiz ? "1" : "0" });
  window.history.replaceState(null, "", `#gallery?${q.toString()}`);
}

const SCALE = 0.5;

export default function Gallery() {
  const [params, setParams] = useState<Params>(readParams);
  const [index, setIndex] = useState<Entry[]>([]);
  const [data, setData] = useState<WrappedDataset | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/gallery/index.json")
      .then((r) => r.json())
      .then(setIndex)
      .catch(() => setError("No /gallery/index.json. Run: pnpm exec tsx scripts/gallery/build-datasets.ts"));
  }, []);

  useEffect(() => {
    const onHash = () => setParams(readParams());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (index.length === 0) return;
    const entry = index.find((e) => e.id === params.ds) || index[0];
    setData(null);
    fetch(entry.src || `/gallery/${entry.id}.json`)
      .then((r) => r.json())
      .then((json: WrappedDataset) => setData(refreshDatasetCopy(json)))
      .catch((e) => setError(String(e)));
  }, [index, params.ds]);

  const set = (patch: Partial<Params>) => {
    const next = { ...params, ...patch };
    writeParams(next);
    setParams(next);
  };

  const height = params.fmt === "carousel" ? 1350 : 1920;
  const cards = useMemo(() => {
    if (!data) return null;
    // A dev tool: every card in story order, whether or not the pool would show it.
    const copy = chooseCopy(data, params.lang, params.tone, STORY_ORDER);
    return STORY_ORDER.map((cardId, idx) => {
      const theme = resolveSlidePalette(params.cw, idx);
      const slide = renderSlideContent(cardId, idx, data, theme, params.lang, {
        isExport: !params.quiz,
        tone: params.tone,
        quizPicked: null,
        copy,
      });
      return (
        <div
          key={idx}
          data-card={idx + 1}
          style={{ width: 1080 * SCALE, height: height * SCALE, overflow: "hidden", position: "relative", flex: "none" }}
        >
          <div style={{ width: 1080, height, transform: `scale(${SCALE})`, transformOrigin: "top left" }}>
            <StoryCanvas theme={theme} lang={params.lang} slideIndex={idx} totalSlides={STORY_ORDER.length} backdrop={slide.backdrop} format={params.fmt} year={data.meta.year}>
              {slide.content}
            </StoryCanvas>
          </div>
        </div>
      );
    });
  }, [data, params, height]);

  const select = "bg-neutral-800 text-white rounded px-2 py-1";
  return (
    <div className="min-h-screen bg-neutral-950 text-white p-4 font-sans">
      <div className="flex flex-wrap items-center gap-3 mb-4 text-[14px]">
        <strong>Card gallery</strong>
        <select className={select} value={params.ds} onChange={(e) => set({ ds: e.target.value })}>
          {index.map((e) => (
            <option key={e.id} value={e.id}>
              {e.id}
            </option>
          ))}
        </select>
        <select className={select} value={params.lang} onChange={(e) => set({ lang: e.target.value as Lang })}>
          <option value="pl">pl</option>
          <option value="en">en</option>
        </select>
        <select className={select} value={params.tone} onChange={(e) => set({ tone: e.target.value as Tone })}>
          <option value="roast">roast</option>
          <option value="classic">classic</option>
        </select>
        <select className={select} value={params.cw} onChange={(e) => set({ cw: e.target.value as ColorwayId })}>
          {COLORWAY_OPTIONS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.id}
            </option>
          ))}
        </select>
        <select className={select} value={params.fmt} onChange={(e) => set({ fmt: e.target.value as ExportFormat })}>
          <option value="stories">stories 9:16</option>
          <option value="carousel">carousel 4:5</option>
        </select>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={params.quiz} onChange={(e) => set({ quiz: e.target.checked })} /> interactive (quiz)
        </label>
        <span className="opacity-60">{index.find((e) => e.id === params.ds)?.label}</span>
      </div>
      {error && <p className="text-red-400">{error}</p>}
      <div id="gallery-ready" data-ready={cards ? "1" : "0"} className="flex flex-wrap gap-4">
        {cards}
      </div>
    </div>
  );
}
