import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CaretLeft, CaretRight, ChartBar, DotsThree, Export, Pause, Play, SlidersHorizontal, UsersThree } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { renderSlideContent } from "../cards/slideRegistry";
import { StoryCanvas } from "../components/StoryCanvas";
import { CardFrame } from "../components/shell/CardFrame";
import { Wordmark } from "../components/shell/Wordmark";
import { BRAND } from "../config/brand";
import { dict } from "../i18n";
import { chooseCopy } from "../lib/cards/copyPool";
import { NO_OVERRIDES, autoChosen, evaluatePool, selectCards, setCardOn, type CardOverrides } from "../lib/cards/pool";
import type { ShellSettings } from "../lib/persist";
import { fadeUp, slideIn } from "../lib/motion";
import { resolveSlidePalette } from "../theme/colorways";
import type { WrappedDataset } from "../types/wrapped";
import { CustomizePanel, type EditsProp } from "./CustomizePanel";
import { ErrorBoundary } from "./ErrorBoundary";
import { MoreSheet } from "./MoreSheet";
import { ShareSheet } from "./ShareSheet";
import { useCardRenderer } from "./useCardRenderer";

const StatsView = lazy(() => import("../components/StatsView").then((m) => ({ default: m.StatsView })));
const CompareView = lazy(() => import("../components/CompareView").then((m) => ({ default: m.CompareView })));

const SLIDE_MS = 8500;
/** The card swap keeps its own timing: the card area is not part of the shell's motion system. */
const CARD_SWAP = { duration: 0.24, ease: [0.23, 1, 0.32, 1] } as const;
const panelUp = slideIn("y", 40);
const panelSide = slideIn("x", 24);

export interface PlayerProps {
  dataset: WrappedDataset;
  isDemo: boolean;
  /** Cards switched on or off by hand (Customize → Cards). */
  cardOverrides: CardOverrides;
  onCardOverrides: (o: CardOverrides) => void;
  settings: ShellSettings;
  onSettings: (patch: Partial<ShellSettings>) => void;
  regularYt: { plays: number; available: boolean; busy: boolean; onChange: (v: boolean) => void } | null;
  /** Year switch and channel exclusions; null = hide (demo). */
  edits: Omit<EditsProp, "regularYtOn"> | null;
  blendCode: string | null;
  /** Open the comparison right away (someone sent a #blend= link). */
  autoOpenCompare: boolean;
  /** Something outside the player covers it (the privacy page): hold auto-advance. */
  suspended?: boolean;
  onCompareAutoOpened: () => void;
  onHome: () => void;
  onNewFile: () => void;
  onClearData: () => void;
  onToast: (m: string) => void;
}

function useMedia(q: string) {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [q]);
  return m;
}

export default function Player(props: PlayerProps) {
  const { dataset: data, isDemo, settings, onSettings, onToast } = props;
  const { lang, tone, colorwayId } = settings;
  const t = dict(lang);
  const wide = useMedia("(min-width: 1024px)");
  const roomyNav = useMedia("(min-width: 1200px)");

  const [idx, setIdx] = useState(0);

  // The cards for this listener: evaluated from the dataset, then the listener's own changes.
  const pool = useMemo(() => evaluatePool(data), [data]);
  const cardKey = selectCards(pool, props.cardOverrides).join(",");
  const cards = useMemo(() => cardKey.split(","), [cardKey]);
  // The pool texts of this result, picked once for all its cards (the player and the exported images).
  const copy = useMemo(() => chooseCopy(data, lang, tone, cards), [data, lang, tone, cards]);
  const TOTAL = cards.length;
  const totalRef = useRef(TOTAL);
  totalRef.current = TOTAL;
  const cardId = cards[Math.min(idx, cards.length - 1)];
  const titleOf = (id: string) => t.slideTitles[id] ?? id;
  const [dir, setDir] = useState<1 | -1>(1);
  const [progress, setProgress] = useState(0);
  // A rebuilt dataset (year, channels, enrichment) can change the list: stay on the same card if it is still there;
  // if it is gone, the card now in its place starts from the beginning.
  const [prevCards, setPrevCards] = useState(cards);
  if (prevCards !== cards) {
    setPrevCards(cards);
    const at = cards.indexOf(prevCards[idx]);
    setIdx(at >= 0 ? at : Math.min(idx, cards.length - 1));
    if (at < 0) setProgress(0);
  }
  const [paused, setPaused] = useState(false);
  const [holding, setHolding] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [quizPicked, setQuizPicked] = useState<string | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(props.autoOpenCompare);
  // Lazy views mount on first open and then stay, so closing can animate too.
  const [statsSeen, setStatsSeen] = useState(false);
  const [compareSeen, setCompareSeen] = useState(props.autoOpenCompare);
  const openStats = () => {
    setStatsSeen(true);
    setStatsOpen(true);
  };
  const openCompare = () => {
    setCompareSeen(true);
    setCompareOpen(true);
  };
  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.3);
  const customizeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (props.autoOpenCompare) props.onCompareAutoOpened();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const theme = resolveSlidePalette(colorwayId, idx);
  const filePrefix = `${BRAND.name.toLowerCase()}-${data.meta.year}`;
  const renderer = useCardRenderer({ data, colorwayId, lang, tone, filePrefix, cardIds: cards, copy });

  // Fit the 1080×1920 card into the stage box.
  useEffect(() => {
    if (!stageEl) return;
    const update = () => {
      const r = stageEl.getBoundingClientRect();
      if (!r.width || !r.height) return;
      setScale(Math.max(0.12, Math.min(0.62, r.width / 1080, r.height / 1920)));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(stageEl);
    return () => ro.disconnect();
  }, [stageEl]);

  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);

  const idxRef = useRef(idx);
  idxRef.current = idx;
  const go = useCallback((target: number) => {
    if (target < 0 || target >= totalRef.current) return;
    setDir(target >= idxRef.current ? 1 : -1);
    setProgress(0);
    setIdx(target);
  }, []);
  const next = useCallback(() => {
    if (idxRef.current + 1 < totalRef.current) go(idxRef.current + 1);
  }, [go]);
  const prev = useCallback(() => {
    if (idxRef.current > 0) go(idxRef.current - 1);
    else setProgress(0);
  }, [go]);

  const modalOpen = shareOpen || moreOpen || statsOpen || compareOpen || Boolean(props.suspended);
  const stopped =
    !settings.autoAdvance ||
    paused ||
    holding ||
    hidden ||
    modalOpen ||
    customizeOpen ||
    // the quiz only blocks auto-advance when it is actually shown (needs three artists)
    (cardId === "top-artist" && quizPicked === null && data.quiz_top_artist.length === 3) ||
    (idx === TOTAL - 1 && progress >= 1);

  useEffect(() => {
    if (stopped) return;
    const tick = 50;
    const timer = window.setInterval(() => setProgress((p) => Math.min(1, p + tick / SLIDE_MS)), tick);
    return () => window.clearInterval(timer);
  }, [stopped]);

  useEffect(() => {
    if (progress >= 1 && idxRef.current < totalRef.current - 1) next();
  }, [progress, next]);

  // Pre-render the current card for sharing, once the card has settled.
  useEffect(() => {
    if (hidden) return;
    const h = window.setTimeout(() => {
      const ric = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
      const go = () => renderer.render(idx, settings.exportFormat).catch(() => undefined);
      if (ric) ric(go);
      else go();
    }, 900);
    return () => window.clearTimeout(h);
  }, [idx, cardKey, settings.exportFormat, renderer.render, hidden]);

  // Keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      } else if (e.key === " " && !(el && el.tagName === "BUTTON")) {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === "Escape" && customizeOpen) {
        setCustomizeOpen(false);
        customizeBtnRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, customizeOpen]);

  const slide = useMemo(
    () => renderSlideContent(cardId, idx, data, theme, lang, { isExport: false, quizPicked, onPickQuiz: setQuizPicked, tone, copy }),
    [cardId, idx, data, theme, lang, quizPicked, tone, copy]
  );

  // Tap zones (30/70), hold to pause, swipe.
  const pointer = useRef<{ x: number; y: number; t: number; id: number; holdTimer: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, a, input")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const holdTimer = window.setTimeout(() => setHolding(true), 220);
    pointer.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, holdTimer };
  };
  const endPointer = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const s = pointer.current;
    pointer.current = null;
    setHolding(false);
    if (!s) return;
    window.clearTimeout(s.holdTimer);
    if (cancelled) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    const dt = performance.now() - s.t;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) next();
      else prev();
      return;
    }
    if (dt < 200 && Math.abs(dx) < 10 && Math.abs(dy) < 10) {
      const r = e.currentTarget.getBoundingClientRect();
      if (e.clientX - r.left < r.width * 0.3) prev();
      else next();
    }
  };

  /** Customize → Cards: after any change the story starts again from the first card. */
  const toggleCard = (id: string, on: boolean) => {
    const autoOn = autoChosen(pool).has(id);
    setDir(-1);
    setProgress(0);
    setIdx(0);
    setQuizPicked(null);
    props.onCardOverrides(setCardOn(props.cardOverrides, id, on, autoOn));
  };

  /** Customize → Cards → back to the automatic choice; the story starts again like after a toggle. */
  const resetCards = () => {
    setDir(-1);
    setProgress(0);
    setIdx(0);
    setQuizPicked(null);
    props.onCardOverrides(NO_OVERRIDES);
  };

  const closeCustomize = () => {
    setCustomizeOpen(false);
    requestAnimationFrame(() => customizeBtnRef.current?.focus());
  };

  const cardW = 1080 * scale;
  /** Desktop with Customize open: card and panel sit together in the middle. */
  const grouped = wide && customizeOpen;
  const progressBar = (
    <div className="flex items-center gap-2" style={{ width: Math.max(cardW, 240) }}>
      <div
        className="flex-1 grid gap-1"
        style={{ gridTemplateColumns: `repeat(${TOTAL}, minmax(0, 1fr))` }}
        role="progressbar"
        aria-label={t.player.progress}
        aria-valuemin={1}
        aria-valuemax={TOTAL}
        aria-valuenow={idx + 1}
        aria-valuetext={t.player.cardOf(idx + 1, TOTAL, titleOf(cardId))}
      >
        {Array.from({ length: TOTAL }, (_, i) => (
          <div key={i} className="h-[3px] rounded-full bg-white/15 overflow-hidden">
            <div
              className={`h-full w-full origin-left ${i === idx ? "bg-accent" : "bg-ink/60"}`}
              style={{ transform: `scaleX(${i < idx ? 1 : i === idx ? (settings.autoAdvance ? progress : 1) : 0})` }}
            />
          </div>
        ))}
      </div>
      <button
        type="button"
        className="btn btn-ghost btn-icon -my-2 -mr-3"
        onClick={() => {
          if (!settings.autoAdvance) {
            onSettings({ autoAdvance: true });
            setPaused(false);
          } else setPaused((p) => !p);
        }}
        aria-label={!settings.autoAdvance || paused ? t.player.play : t.player.pause}
        aria-pressed={!settings.autoAdvance || paused}
      >
        {!settings.autoAdvance || paused ? <Play size={16} weight="fill" aria-hidden="true" /> : <Pause size={16} weight="fill" aria-hidden="true" />}
      </button>
    </div>
  );

  const card = (
    <div
      className="touch-story relative cursor-pointer"
      style={{ overscrollBehavior: "none" }}
      onPointerDown={onPointerDown}
      onPointerUp={(e) => endPointer(e)}
      onPointerCancel={(e) => endPointer(e, true)}
      onPointerLeave={(e) => pointer.current && endPointer(e, true)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <CardFrame scale={scale} radius={wide ? 22 : 16} className="shadow-[0_20px_50px_rgba(0,0,0,0.45),0_0_0_1px_rgba(255,255,255,0.06)]">
        <ErrorBoundary
          resetKey={`${idx}-${cardId}-${colorwayId}-${lang}-${tone}`}
          fallback={(reset) => (
            <div className="w-[1080px] h-[1920px] bg-raised flex flex-col items-center justify-center gap-10 p-24 text-center">
              <p className="font-display font-bold text-[64px] leading-tight">{t.boundary.title}</p>
              <p className="text-[40px] text-muted">{t.boundary.body}</p>
              <div className="flex gap-6">
                <button type="button" className="btn btn-primary !text-[36px] !min-h-[110px] !px-12" onClick={reset}>
                  {t.boundary.retry}
                </button>
                <button type="button" className="btn btn-quiet !text-[36px] !min-h-[110px] !px-12" onClick={props.onNewFile}>
                  {t.boundary.another}
                </button>
              </div>
            </div>
          )}
        >
          <AnimatePresence mode="popLayout" initial={false} custom={dir}>
            <motion.div
              key={`${idx}-${cardId}-${colorwayId}-${lang}`}
              custom={dir}
              variants={{
                enter: (d: number) => ({ opacity: 0, x: d * 40 }),
                center: { opacity: 1, x: 0 },
                exit: (d: number) => ({ opacity: 0, x: d * -24 }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={CARD_SWAP}
              className="w-[1080px] h-[1920px]"
            >
              <StoryCanvas theme={theme} lang={lang} slideIndex={idx} totalSlides={TOTAL} backdrop={slide.backdrop} year={data.meta.year}>
                {slide.content}
              </StoryCanvas>
            </motion.div>
          </AnimatePresence>
        </ErrorBoundary>
      </CardFrame>
    </div>
  );

  const actions = [
    { id: "compare", icon: UsersThree, label: t.player.compare, onClick: openCompare },
    { id: "stats", icon: ChartBar, label: t.player.stats, onClick: openStats },
  ] as const;

  const tile = "press min-w-0 flex flex-col items-center justify-center gap-1 min-h-[60px] px-1 rounded-ui-m font-display font-bold text-[13px] leading-tight";
  const tileQuiet = "bg-white/[0.06] shadow-[inset_0_0_0_1px_var(--color-line)] text-ink";

  const actionBar = wide ? (
    <div role="group" aria-label={t.player.actions} className="flex items-center gap-2">
      <button type="button" className="btn btn-primary px-5" onClick={() => setShareOpen(true)} aria-label={t.player.share(idx + 1)}>
        <Export size={20} aria-hidden="true" />
        <span>{t.player.shareShort}</span>
      </button>
      {actions.map((a) => (
        <button key={a.id} type="button" className="btn btn-quiet" onClick={a.onClick}>
          <a.icon size={20} aria-hidden="true" />
          <span>{a.label}</span>
        </button>
      ))}
      <button
        type="button"
        ref={customizeBtnRef}
        className="btn btn-quiet"
        aria-expanded={customizeOpen}
        aria-controls="customize-panel"
        onClick={() => (customizeOpen ? closeCustomize() : setCustomizeOpen(true))}
      >
        <SlidersHorizontal size={20} aria-hidden="true" />
        <span>{t.player.customize}</span>
      </button>
    </div>
  ) : (
    <div role="group" aria-label={t.player.actions} className="w-full max-w-[480px] grid grid-cols-4 gap-1.5">
      <button
        type="button"
        className={`${tile} bg-accent text-white`}
        onClick={() => setShareOpen(true)}
        aria-label={t.player.share(idx + 1)}
      >
        <Export size={22} aria-hidden="true" />
        <span>{t.player.shareShort}</span>
      </button>
      {actions.map((a) => (
        <button
          key={a.id}
          type="button"
          className={`${tile} ${tileQuiet}`}
          onClick={a.onClick}
        >
          <a.icon size={22} aria-hidden="true" />
          <span>{a.label}</span>
        </button>
      ))}
      <button
        type="button"
        ref={customizeBtnRef}
        className={`${tile} ${tileQuiet}`}
        aria-expanded={customizeOpen}
        aria-controls="customize-panel"
        onClick={() => (customizeOpen ? closeCustomize() : setCustomizeOpen(true))}
      >
        <SlidersHorizontal size={22} aria-hidden="true" />
        <span>{t.player.customize}</span>
      </button>
    </div>
  );

  const customize = (
    <CustomizePanel
      t={t}
      onClose={closeCustomize}
      tone={tone}
      onTone={(v) => onSettings({ tone: v })}
      name={settings.userName}
      onName={(v) => onSettings({ userName: v })}
      colorwayId={colorwayId}
      onColorway={(v) => onSettings({ colorwayId: v })}
      lang={lang}
      onLang={(v) => onSettings({ lang: v })}
      regularYt={isDemo || !props.regularYt ? null : { ...props.regularYt, on: settings.includeRegularYt }}
      cards={{
        pool,
        auto: autoChosen(pool),
        shown: cards,
        onToggle: toggleCard,
        onReset: resetCards,
      }}
      edits={isDemo || !props.edits ? null : { ...props.edits, regularYtOn: settings.includeRegularYt }}
    />
  );

  const ambient = theme.isLight ? theme.bg : theme.accent;

  return (
    <div
      className="relative h-[100dvh] w-full overflow-hidden flex flex-col bg-bg text-ink"
      style={{ paddingTop: "env(safe-area-inset-top)", overscrollBehavior: "none" }}
    >
      {/* Ambient colour from the current card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          color: ambient,
          background: "radial-gradient(60% 55% at 50% 45%, currentColor, transparent 70%)",
          opacity: 0.13,
          transition: "color var(--dur-ambient) var(--ease-out)",
        }}
      />

      <header className="relative z-10 shrink-0 h-14 px-4 lg:px-6 flex items-center justify-between gap-3">
        <button type="button" onClick={props.onHome} className="press min-h-[44px] -ml-1 px-1 rounded-ui-s" aria-label={t.brand.home}>
          <Wordmark size="sm" />
        </button>
        <div className="flex items-center gap-2">
          {isDemo && (
            <span className="px-2.5 py-1 rounded-full text-[12px] font-semibold text-muted shadow-[inset_0_0_0_1px_var(--color-line-strong)]">
              {t.player.sample}
            </span>
          )}
          <button type="button" className="btn btn-ghost btn-icon -mr-2.5" aria-label={t.player.more} onClick={() => setMoreOpen(true)}>
            <DotsThree size={24} weight="bold" aria-hidden="true" />
          </button>
        </div>
      </header>

      <main className={`relative z-10 flex-1 min-h-0 flex ${grouped ? "justify-center gap-2" : ""}`}>
        <section
          aria-roledescription="carousel"
          aria-label={t.brand.name}
          className={`relative ${grouped ? "flex-none" : "flex-1"} min-w-0 min-h-0 flex flex-col items-center px-3 lg:px-6 pb-3`}
          style={{
            paddingBottom: customizeOpen && !wide ? 0 : "calc(env(safe-area-inset-bottom) + 12px)",
            width: grouped ? Math.max(cardW, 360) + 200 : undefined,
          }}
        >
          <div className="shrink-0 pt-1 pb-3">{progressBar}</div>

          <div className="relative flex-1 min-h-0 w-full flex items-center justify-center">
            <div ref={setStageEl} className="absolute inset-0" aria-hidden="true" />
            <div className="relative" aria-live="off">
              <p className="sr-only" aria-live="polite">
                {t.player.cardOf(idx + 1, TOTAL, titleOf(cardId))}
              </p>
              {card}
              {/* Desktop: number stack, sits just left of the card */}
              {wide && roomyNav && !customizeOpen && (
                <nav aria-label={t.player.cards} className="absolute right-full top-1/2 -translate-y-1/2 mr-[104px] w-[220px] flex">
                  <ol className="flex flex-col gap-0.5">
                    {cards.map((id, i) => {
                      const on = i === idx;
                      const title = titleOf(id);
                      return (
                        <li key={id}>
                          <button
                            type="button"
                            onClick={() => go(i)}
                            aria-current={on ? "step" : undefined}
                            aria-label={t.player.cardOf(i + 1, TOTAL, title)}
                            title={title}
                            className={`hit group min-h-[36px] flex items-center gap-3 px-2 rounded-ui-s text-left cursor-pointer transition-colors duration-(--dur-press) ease-out ${
                              on ? "text-ink" : "text-muted/70 hover:text-ink"
                            }`}
                          >
                            <span className={`font-display tnum text-[14px] ${on ? "font-bold" : "font-semibold"}`}>
                              {String(i + 1).padStart(2, "0")}
                            </span>
                            {on && (
                              <motion.span
                                key={title}
                                initial={{ opacity: 0 }}
                                animate={fadeUp.animate}
                                className="text-[14px] font-semibold max-w-[160px] leading-tight text-balance"
                              >
                                {title}
                              </motion.span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                </nav>
              )}

              {/* Real buttons for keyboard and screen readers; visible beside the card on desktop. */}
              <button
                type="button"
                onClick={prev}
                disabled={idx === 0}
                aria-label={t.player.prev}
                className={
                  wide
                    ? "btn btn-quiet btn-icon absolute top-1/2 -translate-y-1/2 -left-16"
                    : "sr-only focus:not-sr-only focus:!absolute focus:left-2 focus:top-1/2 btn btn-quiet btn-icon"
                }
              >
                <CaretLeft size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={next}
                disabled={idx === TOTAL - 1}
                aria-label={t.player.next}
                className={
                  wide
                    ? "btn btn-quiet btn-icon absolute top-1/2 -translate-y-1/2 -right-16"
                    : "sr-only focus:not-sr-only focus:!absolute focus:right-2 focus:top-1/2 btn btn-quiet btn-icon"
                }
              >
                <CaretRight size={20} aria-hidden="true" />
              </button>
            </div>
          </div>

          {!(customizeOpen && !wide) && <div className="relative z-10 shrink-0 pt-3 w-full flex justify-center">{actionBar}</div>}

          <AnimatePresence initial={false} mode="popLayout">
          {customizeOpen && !wide && (
            <motion.div
              key="customize"
              id="customize-panel"
              initial={panelUp.initial}
              animate={panelUp.animate}
              exit={panelUp.exit}
              className="shrink-0 w-[calc(100%+24px)] -mx-3 mt-3 h-[46dvh] flex justify-center bg-raised rounded-t-ui-l shadow-[0_-1px_0_var(--color-line)]"
              style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
            >
              <div className="w-full max-w-[560px] min-h-0">{customize}</div>
            </motion.div>
          )}
          </AnimatePresence>
        </section>

        <AnimatePresence initial={false} mode="popLayout">
        {wide && customizeOpen && (
          <motion.aside
            key="customize"
            id="customize-panel"
            initial={panelSide.initial}
            animate={panelSide.animate}
            exit={panelSide.exit}
            className="shrink-0 w-[360px] self-start mt-[52px] max-h-[calc(100%-64px)] h-[620px] bg-raised rounded-ui-l shadow-[inset_0_0_0_1px_var(--color-line),0_30px_80px_rgba(0,0,0,0.5)]"
          >
            {customize}
          </motion.aside>
        )}
        </AnimatePresence>
      </main>

      {renderer.stage}

      <ShareSheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        t={t}
        slideIdx={idx}
        format={settings.exportFormat}
        onFormat={(f) => onSettings({ exportFormat: f })}
        render={renderer.render}
        peek={renderer.peek}
        version={renderer.version}
        cards={cards.map((id) => ({ id, title: titleOf(id) }))}
        filePrefix={filePrefix}
        lang={lang}
        onToast={onToast}
      />
      <MoreSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        t={t}
        isDemo={isDemo}
        autoAdvance={settings.autoAdvance}
        onAutoAdvance={(v) => onSettings({ autoAdvance: v })}
        onNewFile={() => {
          setMoreOpen(false);
          props.onNewFile();
        }}
        onClear={() => {
          setMoreOpen(false);
          props.onClearData();
        }}
      />
      <Suspense fallback={null}>
        {statsSeen && <StatsView open={statsOpen} onClose={() => setStatsOpen(false)} data={data} lang={lang} />}
        {compareSeen && (
          <CompareView
            key={settings.userName}
            open={compareOpen}
            onClose={() => setCompareOpen(false)}
            data={data}
            theme={theme}
            lang={lang}
            cardCount={TOTAL}
            initialName={settings.userName}
            initialBlendParam={props.blendCode}
            onStatusMessage={onToast}
          />
        )}
      </Suspense>
    </div>
  );
}
