import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  CaretLeft,
  CaretRight,
  ChartBar,
  CheckCircle,
  DownloadSimple,
  InstagramLogo,
  Pause,
  Play,
  Smiley,
  SquaresFour,
  UploadSimple,
  Users,
} from "@phosphor-icons/react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";

import { renderSlideContent } from "./cards/slideRegistry";
import { CompareDialog } from "./components/CompareDialog";
import { ExportSheetDialog } from "./components/ExportSheetDialog";
import { FullStatsDialog } from "./components/FullStatsDialog";
import { LandingView } from "./components/LandingView";
import { SetupWizard } from "./components/SetupWizard";
import { StoryCanvas, YtMusicDisc } from "./components/StoryCanvas";
import {
  canNativeShareFiles,
  dataUrlToBlob,
  renderStoryElementToPngDataUrl,
  triggerDataUrlDownload,
} from "./lib/exportStory";
import { SLIDE_TITLES } from "./lib/i18n";
import { COLORWAY_OPTIONS, resolveSlidePalette } from "./theme/colorways";
import type { ColorwayId, ExportFormat, Lang, Tone, WrappedDataset } from "./types/wrapped";

const SLIDE_DURATION_MS = 8500;
const EASE_OUT = [0.23, 1, 0.32, 1] as const;

const SLIDE_STAGE_VARIANTS = {
  enter: (dir: 1 | -1) => ({ opacity: 0.35, x: dir * 36 }),
  center: { opacity: 1, x: 0 },
  exit: (dir: 1 | -1) => ({ opacity: 0.2, x: dir * -24 }),
};

export function App() {
  const [data, setData] = useState<WrappedDataset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [slideIdx, setSlideIdx] = useState(0);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  const [lang, setLang] = useState<Lang>(() => {
    const saved = localStorage.getItem("ytm_wrapped_lang");
    return saved === "en" ? "en" : "pl";
  });
  const [tone, setTone] = useState<Tone>(() => {
    const saved = localStorage.getItem("ytm_wrapped_tone_v2");
    return saved === "classic" ? "classic" : "roast";
  });
  const [colorwayId, setColorwayId] = useState<ColorwayId>(() => {
    const saved = localStorage.getItem("ytm_wrapped_colorway") as ColorwayId | null;
    const valid = COLORWAY_OPTIONS.some((o) => o.id === saved);
    return valid && saved ? saved : "wrapped-mix";
  });
  const [view, setView] = useState<"landing" | "setup" | "wrapped">("landing");
  const [userName, setUserName] = useState("");
  const [defaultData, setDefaultData] = useState<WrappedDataset | null>(null);
  const [isCustomData, setIsCustomData] = useState(false);
  const [paused, setPaused] = useState(false);
  const [holding, setHolding] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [exportSheetOpen, setExportSheetOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [initialBlendParam] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("blend");
  });
  const [tabHidden, setTabHidden] = useState(false);
  const [progress, setProgress] = useState(0);
  const [exportState, setExportState] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("stories");
  const [exportSlideIdx, setExportSlideIdx] = useState(0);
  const [stageScale, setStageScale] = useState(0.42);
  const [statusMessage, setStatusMessage] = useState("");
  const [quizPicked, setQuizPicked] = useState<string | null>(null);

  const [stageWrapEl, setStageWrapEl] = useState<HTMLDivElement | null>(null);
  const exportNodeRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const justSwipedRef = useRef(false);

  const totalSlides = SLIDE_TITLES.length;
  const activeTheme = resolveSlidePalette(colorwayId, slideIdx);
  const exportTheme = resolveSlidePalette(colorwayId, exportSlideIdx);

  useEffect(() => {
    localStorage.setItem("ytm_wrapped_lang", lang);
    document.documentElement.lang = lang;
    setStatusMessage("");
  }, [lang]);

  useEffect(() => {
    localStorage.setItem("ytm_wrapped_colorway", colorwayId);
  }, [colorwayId]);

  useEffect(() => {
    localStorage.setItem("ytm_wrapped_tone_v2", tone);
  }, [tone]);

  useEffect(() => {
    if (!statusMessage) return;
    const t = window.setTimeout(() => setStatusMessage(""), 3800);
    return () => window.clearTimeout(t);
  }, [statusMessage]);

  useEffect(() => {
    fetch("/data/wrapped-2026.json")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: WrappedDataset) => {
        setDefaultData(json);
        setData(json);
        if (initialBlendParam) setCompareOpen(true);
      })
      .catch((err) => setError(String(err)));
  }, [initialBlendParam]);

  useEffect(() => {
    const el = stageWrapEl;
    if (!el) return;
    const updateScale = () => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const s = Math.min(rect.width / 1080, rect.height / 1920);
      setStageScale(Math.max(0.18, Math.min(0.65, s)));
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    return () => ro.disconnect();
  }, [stageWrapEl]);

  useEffect(() => {
    const onVis = () => setTabHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const currentSlide = useMemo(() => {
    if (!data) return null;
    return renderSlideContent(slideIdx, data, activeTheme, lang, {
      isExport: false,
      quizPicked,
      onPickQuiz: setQuizPicked,
      tone,
    });
  }, [data, slideIdx, activeTheme, lang, quizPicked, tone]);

  const exportSlide = useMemo(() => {
    if (!data) return null;
    return renderSlideContent(exportSlideIdx, data, exportTheme, lang, { isExport: true, tone });
  }, [data, exportSlideIdx, exportTheme, lang, tone]);

  const effectivePaused =
    view !== "wrapped" ||
    paused ||
    holding ||
    statsOpen ||
    exportSheetOpen ||
    compareOpen ||
    tabHidden ||
    exportState !== null ||
    (slideIdx === 5 && quizPicked === null);

  const goNext = useCallback(() => {
    setSlideDir(1);
    setProgress(0);
    setSlideIdx((prev) => (prev + 1 < totalSlides ? prev + 1 : 0));
  }, [totalSlides]);

  const goPrev = useCallback(() => {
    setSlideDir(-1);
    setProgress(0);
    setSlideIdx((prev) => (prev > 0 ? prev - 1 : totalSlides - 1));
  }, [totalSlides]);

  const jumpTo = useCallback(
    (idx: number) => {
      setSlideDir(idx >= slideIdx ? 1 : -1);
      setProgress(0);
      setSlideIdx(idx);
    },
    [slideIdx]
  );

  useEffect(() => {
    if (!data || effectivePaused) return;
    const tickMs = 50;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + tickMs / SLIDE_DURATION_MS;
        if (next >= 1) {
          setSlideDir(1);
          setSlideIdx((s) => (s + 1 < totalSlides ? s + 1 : 0));
          return 0;
        }
        return next;
      });
    }, tickMs);
    return () => window.clearInterval(timer);
  }, [data, effectivePaused, totalSlides]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (view !== "wrapped" || statsOpen || exportSheetOpen || compareOpen) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [view, statsOpen, exportSheetOpen, compareOpen, goNext, goPrev]);

  const captureSpecificSlide = useCallback(async (targetIdx: number): Promise<string> => {
    flushSync(() => {
      setExportSlideIdx(targetIdx);
    });
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    if (!exportNodeRef.current) throw new Error("Export canvas unavailable");
    const height = exportFormat === "carousel" ? 1350 : 1920;
    return renderStoryElementToPngDataUrl(exportNodeRef.current, { width: 1080, height });
  }, [exportFormat]);

  const canNativeShare = canNativeShareFiles();

  const handleQuickExportCurrent = async () => {
    if (!data || exportState) return;
    try {
      setExportState(lang === "pl" ? "Przygotowuję PNG..." : "Rendering PNG...");
      const dataUrl = await captureSpecificSlide(slideIdx);
      const num = String(slideIdx + 1).padStart(2, "0");
      const slug = SLIDE_TITLES[slideIdx].id;
      const suffix = exportFormat === "carousel" ? "4x5" : "9x16";
      const dimsLabel = exportFormat === "carousel" ? "1080x1350" : "1080x1920";
      const filename = `ytm-wrapped-2026-${num}-${slug}-${lang}-${suffix}.png`;

      if (canNativeShare) {
        const blob = await dataUrlToBlob(dataUrl);
        const file = new File([blob], filename, { type: "image/png" });
        if (navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              files: [file],
              title: "YouTube Music Wrapped 2026",
            });
            setStatusMessage(
              lang === "pl" ? `Udostępniono kartę ${num} (${dimsLabel})` : `Shared card ${num} (${dimsLabel})`
            );
            return;
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") {
              return;
            }
          }
        }
      }

      triggerDataUrlDownload(dataUrl, filename);
      setStatusMessage(
        lang === "pl" ? `Pobrano kartę ${num} (${dimsLabel} PNG)` : `Downloaded slide ${num} (${dimsLabel} PNG)`
      );
    } catch (err) {
      setStatusMessage(String(err));
    } finally {
      setExportState(null);
    }
  };

  const ctaColor = activeTheme.isLight ? "#111216" : activeTheme.accent;
  const ctaTextColor = activeTheme.isLight ? "#FFFFFF" : activeTheme.accentText;

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait">
        {error ? (
          <motion.div
            key="error"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="min-h-[100dvh] flex items-center justify-center p-6 text-center"
          >
            <div className="max-w-md rounded-3xl bg-[#13131b] border border-white/10 p-8">
              <h1 className="font-display text-2xl font-bold mb-2">
                {lang === "pl" ? "Nie wczytano danych Wrapped" : "Could not load Wrapped dataset"}
              </h1>
              <p className="text-sm text-[#b5b4c2]">{error}</p>
            </div>
          </motion.div>
        ) : view === "landing" ? (
          <motion.div
            key="landing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
          >
            <LandingView
              lang={lang}
              onChangeLang={setLang}
              hasBlendInvite={Boolean(initialBlendParam)}
              onStartSetup={() => setView("setup")}
              onOpenDemo={() => {
                if (defaultData) {
                  setData(defaultData);
                  setIsCustomData(false);
                }
                setSlideIdx(0);
                setSlideDir(1);
                setProgress(0);
                setQuizPicked(null);
                setView("wrapped");
              }}
            />
          </motion.div>
        ) : view === "setup" ? (
          <motion.div
            key="setup"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
          >
            <SetupWizard
              lang={lang}
              onChangeLang={setLang}
              defaultDataset={defaultData}
              initialTone={tone}
              initialColorway={colorwayId}
              initialName={userName}
              onBack={() => setView("landing")}
              onComplete={({
                dataset,
                isCustom,
                filename,
                tone: nextTone,
                colorwayId: nextCw,
                userName: nextName,
              }) => {
                setData(dataset);
                setIsCustomData(isCustom);
                setTone(nextTone);
                setColorwayId(nextCw);
                setUserName(nextName);
                setSlideIdx(0);
                setSlideDir(1);
                setProgress(0);
                setQuizPicked(null);
                setStatusMessage(
                  isCustom
                    ? lang === "pl"
                      ? `Załadowano ${filename} (${dataset.overview.valid_plays.toLocaleString("pl-PL").replace(/ /g, "\u00a0")} odsłuchów)`
                      : `Loaded ${filename} (${dataset.overview.valid_plays.toLocaleString("en-US")} plays)`
                    : ""
                );
                setView("wrapped");
              }}
            />
          </motion.div>
        ) : !data || !currentSlide || !exportSlide ? (
          <motion.div
            key="wrapped-loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="min-h-[100dvh] flex flex-col items-center justify-center gap-4 bg-[#09090d]"
          >
            <YtMusicDisc fill="#FF1E42" size={56} />
            <p className="text-xs font-bold tracking-widest uppercase text-[#b5b4c2]">
              {lang === "pl" ? "Ładowanie YouTube Music Wrapped 2026..." : "Loading YouTube Music Wrapped 2026..."}
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="wrapped"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
            style={{
              paddingTop: "env(safe-area-inset-top)",
              paddingBottom: "env(safe-area-inset-bottom)",
            }}
            className="h-[100dvh] sm:h-auto sm:min-h-[100dvh] w-full bg-[#09090d] text-[#f8f7f3] flex flex-col overflow-hidden sm:overflow-x-clip sm:overflow-y-visible relative"
    >
      {/* Top Studio Header */}
      <header className="shrink-0 w-full border-b border-white/[0.08] bg-[#0d0d13]/85 backdrop-blur-xl shadow-[inset_0_-1px_0_rgba(255,255,255,0.04)] px-3 py-2 sm:px-6 sm:py-3 flex items-center justify-between gap-2 z-20">
        <button
          type="button"
          onClick={() => setView("landing")}
          className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
          title={lang === "pl" ? "Wróć na ekran startowy" : "Back to landing"}
        >
          <YtMusicDisc fill="#FF1E42" size={26} />
          <span className="font-display font-black text-sm tracking-tight truncate sm:hidden tabular-nums">
            {data.meta.year}
          </span>
          <span className="font-display font-black text-sm sm:text-base tracking-tight truncate hidden sm:inline">
            YouTube Music Wrapped {data.meta.year}
          </span>
          {isCustomData && (
            <span className="hidden md:inline-block px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold uppercase tracking-wider shrink-0">
              {lang === "pl" ? "Własne dane" : "Custom data"}
            </span>
          )}
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2" role="toolbar" aria-label="Story controls">
          <button
            type="button"
            onClick={() => setView("setup")}
            title={lang === "pl" ? "Wgraj swój plik Takeout (.zip / .html / .json)" : "Upload your Takeout"}
            aria-label={lang === "pl" ? "Wgraj własne dane Takeout" : "Upload Takeout"}
            className={`inline-flex items-center justify-center gap-1.5 w-8 h-8 lg:w-auto lg:px-3 rounded-full text-xs font-bold transition-all active:scale-[0.95] cursor-pointer shrink-0 ${
              isCustomData ? "bg-emerald-500/20 text-emerald-300" : "bg-white/[0.09] hover:bg-white/[0.15]"
            }`}
          >
            <UploadSimple size={15} weight="bold" aria-hidden="true" />
            <span className="hidden lg:inline">{lang === "pl" ? "Wgraj Takeout" : "Upload"}</span>
          </button>

          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            title={lang === "pl" ? "Porównaj gust ze znajomym" : "Compare with friend"}
            aria-label={lang === "pl" ? "Porównaj ze znajomym" : "Compare with friend"}
            className="inline-flex items-center justify-center gap-1.5 w-8 h-8 lg:w-auto lg:px-3 rounded-full bg-white/[0.09] hover:bg-white/[0.15] text-xs font-bold transition-all active:scale-[0.95] cursor-pointer shrink-0"
          >
            <Users size={15} weight="bold" aria-hidden="true" />
            <span className="hidden lg:inline">{lang === "pl" ? "Porównaj" : "Compare"}</span>
          </button>

          <button
            type="button"
            aria-pressed={tone === "classic"}
            onClick={() => setTone((prev) => (prev === "roast" ? "classic" : "roast"))}
            title={lang === "pl" ? "Przełącz na łagodniejszy ton (Grzeczniej)" : "Switch to polite mode"}
            aria-label={lang === "pl" ? "Przełącz na grzeczniejszy ton" : "Switch to polite mode"}
            className={`inline-flex items-center justify-center gap-1.5 w-8 h-8 lg:w-auto lg:px-3 rounded-full text-xs font-bold transition-all active:scale-[0.95] cursor-pointer shrink-0 ${
              tone === "classic"
                ? "bg-white text-[#09090d]"
                : "bg-white/[0.09] hover:bg-white/[0.15] text-[#f8f7f3]"
            }`}
          >
            <Smiley size={15} weight={tone === "classic" ? "fill" : "bold"} aria-hidden="true" />
            <span className="hidden lg:inline">{lang === "pl" ? "Grzeczniej" : "Polite"}</span>
          </button>

          <div
            role="group"
            aria-label={lang === "pl" ? "Język" : "Language"}
            className="flex items-center rounded-full bg-white/[0.07] p-0.5 border border-white/10 shrink-0"
          >
            {(["pl", "en"] as const).map((code) => (
              <button
                key={code}
                type="button"
                aria-pressed={lang === code}
                onClick={() => setLang(code)}
                className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full font-display text-[11px] sm:text-xs font-extrabold uppercase transition-colors cursor-pointer ${
                  lang === code ? "bg-white text-[#09090d]" : "text-[#b5b4c2] hover:text-white"
                }`}
              >
                {code}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label={lang === "pl" ? "Paleta kart" : "Poster palette"}
            className="hidden md:flex items-center gap-1.5 px-2 py-1 rounded-full bg-white/[0.06] border border-white/10"
          >
            {COLORWAY_OPTIONS.map((cw) => {
              const active = cw.id === colorwayId;
              return (
                <button
                  key={cw.id}
                  type="button"
                  aria-pressed={active}
                  aria-label={lang === "pl" ? cw.labelPl : cw.labelEn}
                  title={lang === "pl" ? cw.labelPl : cw.labelEn}
                  onClick={() => setColorwayId(cw.id)}
                  style={{
                    background: cw.swatch,
                    boxShadow: active ? "0 0 0 2px #09090d, 0 0 0 4px #ffffff" : "none",
                  }}
                  className="w-5 h-5 rounded-full transition-transform active:scale-95 cursor-pointer"
                />
              );
            })}
          </div>

          <button
            type="button"
            aria-label={paused ? (lang === "pl" ? "Wznów" : "Resume") : lang === "pl" ? "Pauza" : "Pause"}
            onClick={() => setPaused((p) => !p)}
            className="w-8 h-8 rounded-full bg-white/[0.09] hover:bg-white/[0.15] flex items-center justify-center text-white transition-all active:scale-[0.95] shrink-0 cursor-pointer"
          >
            {paused ? <Play size={14} weight="fill" /> : <Pause size={14} weight="fill" />}
          </button>

          <button
            type="button"
            onClick={() => setStatsOpen(true)}
            aria-label={lang === "pl" ? "Pełne statystyki" : "Full stats"}
            className="inline-flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:px-3 py-1.5 rounded-full bg-white/[0.09] hover:bg-white/[0.15] text-xs font-bold transition-all active:scale-[0.95] cursor-pointer shrink-0"
          >
            <ChartBar size={16} weight="bold" aria-hidden="true" />
            <span className="hidden lg:inline">
              {lang === "pl" ? "Statystyki" : "Stats"}
            </span>
          </button>
        </div>
      </header>

      {/* Main Stage */}
      <main className="relative flex-1 min-h-0 flex flex-col xl:flex-row items-center justify-center gap-2 sm:gap-6 xl:gap-16 px-2 sm:px-6 py-2 sm:py-4 max-w-[1380px] w-full mx-auto">
        {/* Dynamic palette-tinted ambient glow behind theater stage */}
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(circle at 50% 45%, ${activeTheme.isLight ? activeTheme.secondary : activeTheme.accent}, transparent 68%)`,
            opacity: 0.14,
            transition: "background 500ms ease",
          }}
          className="pointer-events-none fixed inset-0 z-0"
        />

        <aside className="relative z-10 hidden xl:flex flex-col gap-1 w-[268px] shrink-0">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#b5b4c2] px-3 mb-1">
            {lang === "pl" ? "12 kart podsumowania" : "12 Story Cards"}
          </div>
          {SLIDE_TITLES.map((item, idx) => {
            const active = idx === slideIdx;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => jumpTo(idx)}
                className={`relative flex items-center justify-between px-3.5 py-2.5 rounded-xl text-left text-sm transition-colors cursor-pointer ${
                  active ? "text-white font-extrabold" : "text-[#b5b4c2] hover:bg-white/[0.05] hover:text-white font-medium"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active-slide"
                    transition={{ type: "spring", stiffness: 460, damping: 35 }}
                    className="absolute inset-0 rounded-xl bg-white/[0.1] border border-white/10"
                  />
                )}
                <span className="relative z-10 truncate">
                  <span className="font-display text-xs font-bold mr-2.5 opacity-60 tabular-nums">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  {lang === "pl" ? item.pl : item.en}
                </span>
                {active && (
                  <span
                    style={{ backgroundColor: activeTheme.isLight ? activeTheme.secondary : activeTheme.accent }}
                    className="relative z-10 w-2.5 h-2.5 rounded-full shrink-0"
                  />
                )}
              </button>
            );
          })}
        </aside>

        {/* Center 9:16 Interactive Poster */}
        <div className="relative z-10 flex flex-col items-center gap-2 sm:gap-3 flex-1 min-h-0 w-full max-w-[460px] h-full sm:h-auto">
          <div
            ref={setStageWrapEl}
            className="relative w-full flex-1 min-h-0 sm:flex-none sm:aspect-[9/16] sm:max-h-[calc(100dvh-190px)] flex items-center justify-center"
          >
            <div
              style={{
                width: 1080 * stageScale,
                height: 1920 * stageScale,
              }}
              className="touch-story relative rounded-[24px] sm:rounded-[28px] overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.7)] ring-1 ring-white/15 bg-[#09090d]"
              onPointerDown={() => setHolding(true)}
              onPointerUp={() => setHolding(false)}
              onPointerCancel={() => setHolding(false)}
              onPointerLeave={() => setHolding(false)}
              onTouchStart={(e) => {
                if (e.touches.length === 1) {
                  touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
                }
              }}
              onTouchEnd={(e) => {
                const start = touchStartRef.current;
                touchStartRef.current = null;
                if (!start || e.changedTouches.length === 0) return;
                const dx = e.changedTouches[0].clientX - start.x;
                const dy = e.changedTouches[0].clientY - start.y;
                if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                  justSwipedRef.current = true;
                  window.setTimeout(() => {
                    justSwipedRef.current = false;
                  }, 350);
                  setHolding(false);
                  if (dx < 0) goNext();
                  else goPrev();
                }
              }}
            >
              <div
                style={{
                  width: 1080,
                  height: 1920,
                  transform: `scale(${stageScale})`,
                  transformOrigin: "top left",
                }}
                className="relative overflow-hidden"
              >
                <AnimatePresence mode="popLayout" initial={false} custom={slideDir}>
                  <motion.div
                    key={`${slideIdx}-${colorwayId}-${lang}`}
                    custom={slideDir}
                    variants={SLIDE_STAGE_VARIANTS}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={{ duration: 0.22, ease: EASE_OUT }}
                    className="w-[1080px] h-[1920px]"
                  >
                    <StoryCanvas
                      theme={activeTheme}
                      lang={lang}
                      slideIndex={slideIdx}
                      totalSlides={totalSlides}
                      backdrop={currentSlide.backdrop}
                    >
                      {currentSlide.content}
                    </StoryCanvas>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Stories Progress Bar Overlay */}
              <div className="absolute top-3 left-3 right-3 z-30 pointer-events-none">
                <div className="grid grid-cols-12 gap-1">
                  {SLIDE_TITLES.map((item, idx) => {
                    const fill = idx < slideIdx ? 1 : idx === slideIdx ? progress : 0;
                    return (
                      <div key={item.id} className="h-1 rounded-full bg-white/30 overflow-hidden">
                        <div
                          style={{ transform: `scaleX(${fill})`, transformOrigin: "left center" }}
                          className="h-full w-full bg-white"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                aria-label={lang === "pl" ? "Strefa poprzedniej karty" : "Previous card tap zone"}
                onClick={() => {
                  if (justSwipedRef.current) return;
                  goPrev();
                }}
                className="absolute inset-y-16 left-0 w-[16%] z-20 cursor-pointer bg-transparent"
              />
              <button
                type="button"
                aria-label={lang === "pl" ? "Strefa następnej karty" : "Next card tap zone"}
                onClick={() => {
                  if (justSwipedRef.current) return;
                  goNext();
                }}
                className="absolute inset-y-16 right-0 w-[16%] z-20 cursor-pointer bg-transparent"
              />
            </div>

            <button
              type="button"
              onClick={goPrev}
              aria-label={lang === "pl" ? "Poprzednia karta" : "Previous slide"}
              className="hidden sm:flex absolute -left-11 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 items-center justify-center transition-colors cursor-pointer"
            >
              <CaretLeft size={20} weight="bold" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label={lang === "pl" ? "Następna karta" : "Next slide"}
              className="hidden sm:flex absolute -right-11 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 items-center justify-center transition-colors cursor-pointer"
            >
              <CaretRight size={20} weight="bold" />
            </button>
          </div>

          <div className="shrink-0 flex md:hidden items-center gap-2 py-0.5">
            {COLORWAY_OPTIONS.map((cw) => {
              const active = cw.id === colorwayId;
              return (
                <button
                  key={cw.id}
                  type="button"
                  aria-pressed={active}
                  aria-label={lang === "pl" ? cw.labelPl : cw.labelEn}
                  onClick={() => setColorwayId(cw.id)}
                  style={{
                    background: cw.swatch,
                    boxShadow: active ? "0 0 0 2px #09090d, 0 0 0 4px #ffffff" : "none",
                  }}
                  className="w-5 h-5 rounded-full cursor-pointer"
                />
              );
            })}
          </div>

          <div className="shrink-0 flex items-center justify-center gap-2 w-full whitespace-nowrap">
            <button
              type="button"
              disabled={exportState !== null}
              onClick={handleQuickExportCurrent}
              style={{ backgroundColor: ctaColor, color: ctaTextColor }}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 min-h-[44px] rounded-full font-display font-extrabold text-sm transition-transform active:scale-[0.97] disabled:opacity-60 cursor-pointer"
            >
              {canNativeShare ? (
                <InstagramLogo size={18} weight="bold" aria-hidden="true" />
              ) : (
                <DownloadSimple size={18} weight="bold" aria-hidden="true" />
              )}
              <span>
                {exportState ||
                  (canNativeShare
                    ? lang === "pl"
                      ? "Udostępnij na IG"
                      : "Share to IG"
                    : lang === "pl"
                    ? `Pobierz PNG (${exportFormat === "carousel" ? "1080x1350" : "1080x1920"})`
                    : `Save PNG (${exportFormat === "carousel" ? "1080x1350" : "1080x1920"})`)}
              </span>
            </button>

            <button
              type="button"
              disabled={exportState !== null}
              onClick={() => setExportSheetOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 min-h-[44px] rounded-full bg-white/10 hover:bg-white/15 font-bold text-sm transition-all active:scale-[0.97] disabled:opacity-60 cursor-pointer shrink-0"
            >
              <SquaresFour size={18} weight="bold" aria-hidden="true" />
              <span>{lang === "pl" ? "Wybierz karty" : "Pick cards"}</span>
            </button>
          </div>
        </div>
      </main>

      {/* Floating auto-dismissing studio toast pill */}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 sm:bottom-6 inset-x-4 z-40 flex justify-center"
      >
        <AnimatePresence>
          {statusMessage && (
            <motion.div
              key={statusMessage}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="pointer-events-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-full studio-surface border border-white/15 text-xs font-bold text-white"
            >
              <CheckCircle size={16} weight="fill" className="text-emerald-400 shrink-0" aria-hidden="true" />
              <span>{statusMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Off-screen unscaled export stage */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          left: "-99999px",
          top: 0,
          width: 1080,
          height: exportFormat === "carousel" ? 1350 : 1920,
          pointerEvents: "none",
          zIndex: -1,
        }}
      >
        <div ref={exportNodeRef} style={{ width: 1080, height: exportFormat === "carousel" ? 1350 : 1920 }}>
          <StoryCanvas
            theme={exportTheme}
            lang={lang}
            slideIndex={exportSlideIdx}
            totalSlides={totalSlides}
            backdrop={exportSlide.backdrop}
            format={exportFormat}
          >
            {exportSlide.content}
          </StoryCanvas>
        </div>
      </div>

      <FullStatsDialog open={statsOpen} onClose={() => setStatsOpen(false)} data={data} lang={lang} />
      <ExportSheetDialog
        open={exportSheetOpen}
        onClose={() => setExportSheetOpen(false)}
        lang={lang}
        currentSlideIdx={slideIdx}
        exportFormat={exportFormat}
        colorwayId={colorwayId}
        onChangeFormat={setExportFormat}
        captureSlide={captureSpecificSlide}
        onDoneMessage={setStatusMessage}
      />
      <CompareDialog
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        data={data}
        theme={activeTheme}
        lang={lang}
        initialName={userName}
        initialBlendParam={initialBlendParam}
        onStatusMessage={setStatusMessage}
      />
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}

export default App;
