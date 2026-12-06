import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowSquareOut,
  ArrowUpRight,
  Check,
  Copy,
  Export,
  ListChecks,
  Prohibit,
  Question,
  WifiSlash,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { TakeoutGuideMockup } from "../components/TakeoutGuideMockup";
import { LangSwitch } from "../components/shell/LangSwitch";
import { SwitchRow } from "../components/shell/Switch";
import { Wordmark } from "../components/shell/Wordmark";
import { useOnline } from "../hooks/useOnline";
import { dict, type Dict } from "../i18n";
import { fadeUp, slideIn } from "../lib/motion";
import { warmForOffline } from "../lib/offlineWarmup";
import { clearEnrichPending, markEnrichPending } from "../lib/enrich/pending";
import { waiting, wizardStep } from "../lib/persist";
import {
  coolTakeout,
  loadKeptSession,
  parseTakeout,
  TakeoutError,
  type EnrichState,
  type TakeoutErrorCode,
  type TakeoutSession,
} from "../lib/takeoutClient";
import type { Lang, WrappedDataset } from "../types/wrapped";
import { PhoneHints, TrustFacts, TrustFootnotes, UploadDock, type OS } from "./parts";
import { EnrichWaitScreen, ErrorScreen, ProcessingScreen, RevealScreen, WarningScreen, type Stage } from "./screens";

const TAKEOUT_URL = "https://takeout.google.com/settings/takeout/custom/youtube";
/** Steps 1–5 are numbered; step 0 is the "before you start" page. */
const LAST = 5;

type Phase = "wizard" | "processing" | "error" | "warning" | "reveal";

export interface SetupResult {
  session: TakeoutSession;
  dataset: WrappedDataset;
}

interface Props {
  lang: Lang;
  onChangeLang: (l: Lang) => void;
  /** "resume": where the wizard was left; "upload": straight to the upload step; "enrich": carry on enriching the kept upload (its tab closed while waiting). */
  entry: "resume" | "upload" | "enrich";
  welcomeBack: boolean;
  coversEnabled: boolean;
  onCovers: (v: boolean) => void;
  onBack: () => void;
  onDone: (r: SetupResult) => void;
  /** Newer cards from the enrichment still running after the first ones were shown (spec W10). */
  onEnriched: (session: TakeoutSession, dataset: WrappedDataset) => void;
}

const WORKING: EnrichState["phase"][] = ["artists", "tracks", "videos"];

const isTouch = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
const platform = (): OS => {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && isTouch())) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
};
const returnUrl = () => `${window.location.origin}${window.location.pathname}#wracam`;

function useWide() {
  const q = "(min-width: 1024px)";
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return m;
}

export default function SetupFlow(props: Props) {
  const { lang } = props;
  const t = dict(lang);
  const wide = useWide();
  const online = useOnline();
  const touch = useMemo(isTouch, []);
  const os = useMemo(platform, []);

  const [step, setStepState] = useState(() => (props.entry === "upload" ? 4 : wizardStep.get()));
  const [phase, setPhase] = useState<Phase>("wizard");
  const [openedTakeout, setOpenedTakeout] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [stage, setStage] = useState<Stage>("unzip");
  const [pct, setPct] = useState(0);
  const [events, setEvents] = useState<number | null>(null);
  const [errorCode, setErrorCode] = useState<TakeoutErrorCode | null>(null);
  const [errorCopied, setErrorCopied] = useState(false);
  const [result, setResult] = useState<SetupResult | null>(null);
  const [coversUsed, setCoversUsed] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [enrichState, setEnrichState] = useState<EnrichState | null>(null);
  const enrichRef = useRef<{ run: () => void; showNow: () => void } | null>(null);
  const limitTimer = useRef<number | null>(null);
  useEffect(() => () => {
    if (limitTimer.current !== null) window.clearTimeout(limitTimer.current);
  }, []);
  const [waitingSince] = useState(() => waiting.get());
  const rootRef = useRef<HTMLDivElement | null>(null);
  const userMoved = useRef(false);

  // Load the parser, player and export code now, so the rest works offline.
  useEffect(() => {
    warmForOffline();
    return () => coolTakeout();
  }, []);

  const advanceTimer = useRef<number | null>(null);
  useEffect(() => () => {
    if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
  }, []);

  const setStep = (s: number) => {
    if (advanceTimer.current) {
      window.clearTimeout(advanceTimer.current);
      advanceTimer.current = null;
    }
    userMoved.current = true;
    setStepState(s);
    if (s <= 4) wizardStep.set(s);
  };

  // After a step change made by the user: focus the step's heading.
  useEffect(() => {
    if (!userMoved.current) return;
    const h = window.setTimeout(() => {
      const el = rootRef.current?.querySelector<HTMLElement>("[data-step-focus]");
      if (!el) return;
      el.focus({ preventScroll: true });
      if (wide) el.closest("li")?.scrollIntoView({ block: "nearest" });
      else window.scrollTo({ top: 0 });
    }, 220);
    return () => window.clearTimeout(h);
  }, [step, phase, wide]);

  // The latest parsed session (owns a Worker). Disposed unless handed to the player.
  const sessionRef = useRef<TakeoutSession | null>(null);
  const releaseSession = () => {
    sessionRef.current?.dispose();
    sessionRef.current = null;
    setResult(null);
  };
  useEffect(
    () => () => {
      abortRef.current?.abort();
      sessionRef.current?.dispose();
    },
    []
  );

  const start = () => {
    if (!files.length) return;
    const covers = props.coversEnabled && navigator.onLine;
    void process(covers, files.some((f) => f.name.toLowerCase().endsWith(".zip")) ? "unzip" : "read", (ac) =>
      parseTakeout(files, {
        signal: ac.signal,
        onProgress: (p) => {
          setStage(p.stage === "done" ? "compute" : p.stage);
          setPct(covers ? p.pct * 0.85 : p.pct);
          if (p.events) setEvents(p.events);
        },
      })
    );
  };

  // The tab closed while the first enrichment waited (limit, server queue): carry on from the kept upload.
  useEffect(() => {
    if (props.entry !== "enrich") return;
    void process(true, "covers", async () => {
      const s = await loadKeptSession();
      if (!s) clearEnrichPending();
      return s;
    });
    // once, on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const process = async (covers: boolean, firstStage: Stage, open: (ac: AbortController) => Promise<TakeoutSession | null>) => {
    releaseSession();
    setCoversUsed(covers);
    const ac = new AbortController();
    abortRef.current = ac;
    setStep(5);
    setPhase("processing");
    setStage(firstStage);
    setPct(covers && firstStage === "covers" ? 0.85 : 0.02);
    setEvents(null);
    let session: TakeoutSession | null = null;
    try {
      session = await open(ac);
      if (!session) {
        setPhase("wizard");
        setStep(4);
        return;
      }
      let dataset = session.dataset;
      if (covers) {
        setStage("covers");
        markEnrichPending();
        dataset = await enrichToCards(session, ac.signal);
      }
      if (ac.signal.aborted) throw new TakeoutError("aborted");
      setEnrichState(null);
      setStage("done");
      setPct(1);
      waiting.clear();
      wizardStep.clear();
      sessionRef.current = session;
      setResult({ session, dataset });
      const months = session.info.coverage?.monthsInYear;
      setPhase(months !== undefined && months < 10 ? "warning" : "reveal");
    } catch (e) {
      if (session && sessionRef.current !== session) session.dispose();
      const code = e instanceof TakeoutError ? e.code : "read-failed";
      if (code === "aborted") {
        if (abortRef.current === ac) {
          setPhase("wizard");
          setStep(4);
        }
        return;
      }
      setErrorCode(code);
      setErrorCopied(false);
      setPhase("error");
    } finally {
      if (abortRef.current === ac) abortRef.current = null;
    }
  };

  /**
   * Resolves with the first cards: when every queue is settled, or at "show
   * now". A limit, the server queue or an error keep the waiting screen up
   * (E6: blocking is the default); the run goes on after the first cards and
   * later datasets replace them through onEnriched.
   */
  const enrichToCards = (session: TakeoutSession, signal: AbortSignal) =>
    new Promise<WrappedDataset>((resolve, reject) => {
      let first = true;
      const onDataset = (d: WrappedDataset) => {
        if (first) {
          first = false;
          resolve(d);
          return;
        }
        setResult((r) => (r && r.session === session ? { ...r, dataset: d } : r));
        props.onEnriched(session, d);
      };
      const run = () => {
        if (limitTimer.current !== null) window.clearTimeout(limitTimer.current);
        session
          .enrich(
            (st) => {
              if (first) setEnrichState(WORKING.includes(st.phase) || st.phase === "done" ? null : st);
              if (WORKING.includes(st.phase)) setPct(0.85 + 0.15 * (st.done / Math.max(1, st.total)));
              // the limit resets at a known hour: try again a minute after it while the page stays open
              if (st.phase === "waiting-limit" && st.resetsAt) {
                const ms = Math.max(0, Date.parse(st.resetsAt) - Date.now()) + 60_000;
                limitTimer.current = window.setTimeout(run, ms);
              }
            },
            onDataset,
            { includeRegularYt: true, enabled: true }
          )
          .catch(() => {
            /* the worker was closed (cancel, a new upload): nothing to do */
          });
      };
      enrichRef.current = { run, showNow: () => void session.showNow({ includeRegularYt: true }).catch(() => {}) };
      run();
      signal.addEventListener("abort", () => reject(new TakeoutError("aborted")), { once: true });
    });

  const cancel = () => {
    clearEnrichPending();
    setEnrichState(null);
    if (limitTimer.current !== null) window.clearTimeout(limitTimer.current);
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase("wizard");
    setStep(4);
  };

  const backToUpload = (clearFiles: boolean) => {
    if (phase === "warning") releaseSession();
    if (clearFiles) setFiles([]);
    setPhase("wizard");
    setStep(4);
  };

  const errorSecondary = () => {
    if (errorCode === "too-large") {
      navigator.clipboard
        ?.writeText(returnUrl())
        .then(() => setErrorCopied(true))
        .catch(() => undefined);
      return;
    }
    setPhase("wizard");
    setStep(errorCode === "no-history" ? 2 : 1);
  };

  const handOver = (r: SetupResult) => {
    sessionRef.current = null; // the player owns it now
    props.onDone(r);
    clearEnrichPending(); // the player keeps the cards now
  };

  const busy = phase === "processing";

  if (phase === "reveal" && result) {
    return (
      <div ref={rootRef} className="min-h-[100dvh] w-full bg-bg text-ink flex flex-col">
        <RevealScreen t={t} dataset={result.dataset} onDone={() => handOver(result)} />
      </div>
    );
  }

  const ctx: StepCtx = {
    t,
    lang,
    wide,
    touch,
    os,
    online,
    step,
    setStep,
    openedTakeout,
    onOpenTakeout: () => {
      setOpenedTakeout(true);
      advanceTimer.current = window.setTimeout(() => {
        advanceTimer.current = null;
        setStep(2);
      }, 400);
    },
    welcomeBack: props.welcomeBack || waitingSince !== null,
    waitingSince,
  };

  const dock = (hideStart: boolean) => (
    <UploadDock
      t={t}
      files={files}
      setFiles={setFiles}
      coversEnabled={props.coversEnabled}
      onCovers={props.onCovers}
      online={online}
      touch={touch}
      disabled={busy}
      hideStart={hideStart}
      onStart={start}
      startLabel={t.setup.start}
    />
  );

  const countContent =
    phase === "processing" ? (
      enrichState ? (
        <EnrichWaitScreen
          t={t}
          state={enrichState}
          onShowNow={() => enrichRef.current?.showNow()}
          onRetry={() => {
            setEnrichState(null);
            enrichRef.current?.run();
          }}
          onCancel={cancel}
        />
      ) : (
        <ProcessingScreen t={t} stage={stage} pct={pct} events={events} covers={coversUsed} onCancel={cancel} />
      )
    ) : phase === "error" && errorCode ? (
      <ErrorScreen t={t} code={errorCode} copied={errorCopied} onRetry={() => backToUpload(true)} onSecondary={errorSecondary} />
    ) : phase === "warning" && result ? (
      <WarningScreen
        t={t}
        months={result.session.info.coverage?.monthsInYear ?? 0}
        year={result.dataset.meta.year}
        onContinue={() => setPhase("reveal")}
        onAdd={() => backToUpload(false)}
      />
    ) : (
      <StepBody ctx={ctx} title={t.wizard.titles[5]} body={t.wizard.count.body}>
        <p className="mt-3 text-[14px] text-muted text-pretty">{t.wizard.count.idle}</p>
      </StepBody>
    );

  const contentFor = (i: number): ReactNode => {
    if (i === 5) return countContent;
    if (i === 4) return <StepUpload ctx={ctx} dock={wide ? null : dock(true)} />;
    if (i === 3) return <StepExport ctx={ctx} />;
    if (i === 2) return <StepKeep ctx={ctx} />;
    if (i === 1) return <StepOpen ctx={ctx} />;
    return <StepIntro ctx={ctx} />;
  };

  const announce =
    step === 0 ? t.wizard.announceIntro(t.wizard.titles[0]) : t.wizard.announce(step, LAST, t.wizard.titles[step]);

  return (
    <div
      ref={rootRef}
      className="min-h-[100dvh] w-full bg-bg text-ink flex flex-col"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <header className="w-full max-w-[1200px] mx-auto h-16 px-5 sm:px-8 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1">
          {!busy && (
            <button type="button" className="btn btn-ghost btn-icon -ml-2.5" onClick={props.onBack} aria-label={t.common.back}>
              <ArrowLeft size={20} aria-hidden="true" />
            </button>
          )}
          <Wordmark size="sm" />
        </div>
        {!busy && <LangSwitch lang={lang} onChange={props.onChangeLang} />}
      </header>

      {wide ? (
        <div className="w-full max-w-[1200px] mx-auto px-8 pt-6 pb-16 grid grid-cols-[minmax(0,1fr)_380px] gap-16 items-start">
          <nav aria-label={t.wizard.stepsLabel}>
            <ol className="flex flex-col">
              {t.wizard.titles.map((title, i) => {
                const current = i === step;
                const done = i < step;
                const locked = busy || (i === 5 && phase === "wizard");
                return (
                  <li
                    key={i}
                    aria-current={current ? "step" : undefined}
                    className="relative grid grid-cols-[40px_minmax(0,1fr)] gap-x-5"
                  >
                    {i < LAST && (
                      <span
                        aria-hidden="true"
                        className={`absolute left-[19.5px] top-11 bottom-1 w-px ${done ? "bg-white/40" : "bg-line-strong"}`}
                      />
                    )}
                    <StepBadge i={i} current={current} done={done} />
                    <div className={`min-w-0 ${current ? "pb-12" : "pb-4"}`}>
                      {current ? (
                        <motion.div key={`${i}-${phase}`} initial={fadeUp.initial} animate={fadeUp.animate}>
                          <p className="h-10 flex items-center text-[14px] font-semibold text-muted">
                            {i === 0 ? t.wizard.beforeStart : t.wizard.progress(i, LAST)}
                          </p>
                          {contentFor(i)}
                        </motion.div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setStep(i)}
                          disabled={locked}
                          className="hit w-full min-h-[40px] flex items-center justify-between gap-4 text-left rounded-ui-s cursor-pointer disabled:cursor-default group"
                        >
                          <span
                            className={`font-display font-bold text-[18px] transition-colors duration-(--dur-press) ease-out ${
                              done ? "text-ink/85" : "text-muted"
                            } group-enabled:group-hover:text-ink`}
                          >
                            {title}
                          </span>
                          <span className="text-[13px] text-muted shrink-0">
                            {done ? t.wizard.stateDone : t.wizard.stateNext}
                          </span>
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </nav>

          <aside className="sticky top-6 flex flex-col gap-6">
            <section
              aria-labelledby="dock-title"
              className={`rounded-ui-l p-5 bg-raised transition-shadow duration-(--dur-state) ease-out ${
                step === 4 && phase === "wizard"
                  ? "shadow-[inset_0_0_0_1.5px_rgba(245,244,240,0.6)]"
                  : "shadow-[inset_0_0_0_1px_var(--color-line)]"
              }`}
            >
              <h2 id="dock-title" className="font-display font-bold text-[18px] mb-3.5">
                {t.setup.dockTitle}
              </h2>
              {dock(false)}
            </section>
            <section aria-labelledby="trust-title" className="px-1">
              <h2 id="trust-title" className="eyebrow mb-4">
                {t.trust.title}
              </h2>
              <TrustFacts t={t} />
              <div className="mt-5">
                <TrustFootnotes t={t} />
              </div>
            </section>
          </aside>
        </div>
      ) : (
        <MobileWizard ctx={ctx} phase={phase} content={contentFor(step)} canStart={files.length > 0} onStart={start} />
      )}
    </div>
  );
}

/* ---------------- Shared step pieces ---------------- */

interface StepCtx {
  t: Dict;
  lang: Lang;
  wide: boolean;
  touch: boolean;
  os: OS;
  online: boolean;
  step: number;
  setStep: (s: number) => void;
  openedTakeout: boolean;
  onOpenTakeout: () => void;
  welcomeBack: boolean;
  waitingSince: number | null;
}

function StepBadge({ i, current, done }: { i: number; current: boolean; done: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`relative z-[1] w-10 h-10 rounded-full grid place-items-center font-display font-bold text-[15px] tnum transition-colors duration-(--dur-state) ease-out ${
        current
          ? "bg-ink text-bg"
          : done
            ? "bg-[#2a2a31] text-ink"
            : "bg-bg text-muted shadow-[inset_0_0_0_1px_var(--color-line-strong)]"
      }`}
    >
      {done ? <Check size={18} weight="bold" /> : i === 0 ? <Question size={18} weight="bold" /> : i}
    </span>
  );
}

function StepBody({ ctx, title, body, children }: { ctx: StepCtx; title: string; body?: string; children?: ReactNode }) {
  const Tag = ctx.wide ? "h2" : "h1";
  return (
    <div>
      <Tag
        tabIndex={-1}
        data-step-focus
        className={`font-display font-bold tracking-[-0.02em] leading-[1.1] text-balance ${ctx.wide ? "text-[32px]" : "text-[28px]"}`}
      >
        {title}
      </Tag>
      {body && <p className={bodyText}>{body}</p>}
      {children}
    </div>
  );
}

/** The Takeout mockup, drawn large on desktop (it is sized for small cards). */
function Mockup({ ctx, step }: { ctx: StepCtx; step: 0 | 1 | 2 | 3 }) {
  return (
    <div className="mt-7 max-w-[560px]" style={ctx.wide ? { zoom: 1.15 } : undefined}>
      <TakeoutGuideMockup step={step} lang={ctx.lang} />
    </div>
  );
}

const bodyText = "mt-3 text-[16px] leading-relaxed text-muted max-w-[600px] text-pretty";
const linkBtn = "inline-flex items-center min-h-[44px] text-[15px] font-semibold link-quiet";

function NextRow({ ctx, label, showHaveFile = true }: { ctx: StepCtx; label?: string; showHaveFile?: boolean }) {
  if (!ctx.wide) return null;
  const { t } = ctx;
  return (
    <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2">
      <button type="button" className="btn btn-lg btn-primary" onClick={() => ctx.setStep(ctx.step + 1)}>
        <span>{label ?? t.wizard.next}</span>
        <ArrowRight size={20} aria-hidden="true" />
      </button>
      {showHaveFile && (
        <button type="button" className={linkBtn} onClick={() => ctx.setStep(4)}>
          {t.wizard.haveFile}
        </button>
      )}
    </div>
  );
}

function TakeoutLink({ onOpen, className, children }: { onOpen?: () => void; className: string; children: ReactNode }) {
  return (
    <a href={TAKEOUT_URL} target="_blank" rel="noopener noreferrer" className={className} onClick={onOpen}>
      {children}
    </a>
  );
}

const callout = "callout p-4";

/* ---------------- Steps ---------------- */

function StepIntro({ ctx }: { ctx: StepCtx }) {
  const { t } = ctx;
  return (
    <StepBody ctx={ctx} title={t.wizard.intro.title} body={t.wizard.intro.body}>
      {!ctx.wide && (
        <div className="mt-7">
          <TrustFacts t={t} size="lg" />
          <div className="mt-6">
            <TrustFootnotes t={t} />
          </div>
        </div>
      )}
      <NextRow ctx={ctx} label={t.wizard.intro.start} />
    </StepBody>
  );
}

function StepOpen({ ctx }: { ctx: StepCtx }) {
  const { t } = ctx;
  return (
    <StepBody ctx={ctx} title={t.wizard.titles[1]} body={t.wizard.open.body}>
      {ctx.wide && (
        <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2">
          <TakeoutLink onOpen={ctx.onOpenTakeout} className="btn btn-lg btn-primary">
            <span>{t.wizard.open.cta}</span>
            <ArrowSquareOut size={20} aria-hidden="true" />
          </TakeoutLink>
          <button type="button" className={linkBtn} onClick={() => ctx.setStep(4)}>
            {t.wizard.haveFile}
          </button>
        </div>
      )}
      <p className="mt-4 text-[14px] text-muted text-pretty">{t.wizard.open.signIn}</p>
      <Mockup ctx={ctx} step={0} />
    </StepBody>
  );
}

function StepKeep({ ctx }: { ctx: StepCtx }) {
  const { t } = ctx;
  return (
    <StepBody ctx={ctx} title={t.wizard.titles[2]}>
      {ctx.openedTakeout && (
        <div className="callout mt-4 max-w-[600px] flex flex-wrap items-center justify-between gap-x-4 gap-y-0 px-4 pt-3 pb-1 sm:py-1">
          <span className="text-[15px] font-semibold text-pretty">{t.wizard.keep.opened}</span>
          <TakeoutLink className="inline-flex items-center gap-1.5 min-h-[44px] text-[15px] font-semibold link-quiet">
            <span>{t.wizard.keep.openAgain}</span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </TakeoutLink>
        </div>
      )}
      <p className={bodyText}>{t.wizard.keep.body}</p>
      <Mockup ctx={ctx} step={1} />
      <div className="mt-6 grid sm:grid-cols-2 gap-3 max-w-[646px]">
        <div className={callout}>
          <p className="flex items-center gap-2 font-display font-bold text-[15px]">
            <ListChecks size={18} aria-hidden="true" />
            {t.wizard.keep.inTitle}
          </p>
          <p className="mt-1.5 text-[14px] leading-snug text-muted text-pretty">{t.wizard.keep.inBody}</p>
        </div>
        <div className={callout}>
          <p className="flex items-center gap-2 font-display font-bold text-[15px]">
            <Prohibit size={18} aria-hidden="true" />
            {t.wizard.keep.outTitle}
          </p>
          <p className="mt-1.5 text-[14px] leading-snug text-muted text-pretty">{t.wizard.keep.outBody}</p>
        </div>
      </div>
      <NextRow ctx={ctx} />
    </StepBody>
  );
}

function StepExport({ ctx }: { ctx: StepCtx }) {
  const { t } = ctx;
  const [remembered, setRemembered] = useState(() => waiting.get() !== null);
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function" && ctx.touch;

  const sendLink = async () => {
    const url = returnUrl();
    if (canShare) {
      try {
        await navigator.share({ title: t.setup.shareTitle, url });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  };

  return (
    <StepBody ctx={ctx} title={t.wizard.titles[3]} body={t.wizard.export.body}>
      <Mockup ctx={ctx} step={2} />
      <div className={`mt-6 max-w-[646px] ${callout} !pt-3`}>
        <p className="text-[15px] font-semibold">{t.wizard.export.wait}</p>
        <div className="mt-2">
          <SwitchRow
            checked={remembered}
            onChange={(v) => {
              setRemembered(v);
              if (v) waiting.set();
              else waiting.clear();
            }}
            label={t.setup.remember}
            help={remembered ? t.setup.remembered : undefined}
          />
        </div>
        <button type="button" className="btn btn-quiet mt-3" onClick={sendLink}>
          {copied ? <Check size={20} aria-hidden="true" /> : canShare ? <Export size={20} aria-hidden="true" /> : <Copy size={20} aria-hidden="true" />}
          <span>{copied ? t.common.copied : canShare ? t.setup.sendLink : t.setup.copyLink}</span>
        </button>
      </div>
      <NextRow ctx={ctx} label={t.wizard.haveFile} showHaveFile={false} />
    </StepBody>
  );
}

function StepUpload({ ctx, dock }: { ctx: StepCtx; dock: ReactNode }) {
  const { t } = ctx;
  const mins = ctx.waitingSince ? Math.round((Date.now() - ctx.waitingSince) / 60000) : null;
  return (
    <StepBody ctx={ctx} title={ctx.welcomeBack ? t.setup.titleBack : t.wizard.titles[4]}>
      {mins !== null && <p className="mt-2 text-[15px] text-muted text-pretty tnum">{t.setup.returnLine(t.setup.elapsed(mins))}</p>}
      <p className={bodyText}>{t.wizard.upload.body}</p>
      {ctx.wide ? (
        <p className="mt-5 inline-flex items-center gap-2 text-[16px] font-semibold">
          {t.wizard.upload.dockHint}
          <ArrowRight size={20} aria-hidden="true" />
        </p>
      ) : (
        <div className="mt-5">{dock}</div>
      )}

      <div
        className={`mt-6 max-w-[646px] flex gap-3 rounded-ui-m p-4 transition-[background-color,box-shadow] duration-(--dur-state) ease-out ${
          ctx.online
            ? "bg-white/[0.04] shadow-[inset_0_0_0_1px_var(--color-line)]"
            : "bg-white/[0.08] shadow-[inset_0_0_0_1px_var(--color-line-strong)]"
        }`}
      >
        <WifiSlash size={20} aria-hidden="true" className="shrink-0 mt-px" />
        <div aria-live="polite">
          <p className="font-display font-bold text-[15px]">{t.wizard.upload.proofTitle}</p>
          <p className="mt-1 text-[14px] leading-snug text-muted text-pretty">
            {ctx.online ? t.wizard.upload.proofBody : t.wizard.upload.proofOffline}
          </p>
        </div>
      </div>

      {ctx.wide && <Mockup ctx={ctx} step={3} />}
      <div className="mt-5 max-w-[646px]">
        <PhoneHints t={t} touch={ctx.touch} os={ctx.os} />
      </div>
    </StepBody>
  );
}

/* ---------------- Mobile: one step per screen ---------------- */

function MobileWizard({
  ctx,
  phase,
  content,
  canStart,
  onStart,
}: {
  ctx: StepCtx;
  phase: Phase;
  content: ReactNode;
  canStart: boolean;
  onStart: () => void;
}) {
  const { t, step } = ctx;
  /** One readable column, also on tablets. */
  const column = "w-full max-w-[640px] mx-auto px-5";
  const stepIn = slideIn("x", 12);
  const bigBtn = "btn-lg min-w-0";
  const iconBtn = "btn btn-quiet btn-icon w-[52px] min-h-[52px]";
  return (
    <>
      <div className={`${column} pt-1 pb-3 flex items-center justify-between gap-3`}>
        <p className="text-[14px] font-semibold text-muted tnum">
          {step === 0 ? t.wizard.beforeStart : t.wizard.progress(step, LAST)}
        </p>
        <ol className="flex items-center gap-1.5" aria-label={t.wizard.stepsLabel}>
          {Array.from({ length: LAST }, (_, k) => {
            const i = k + 1;
            const current = i === step;
            const done = i < step;
            return (
              <li key={i} aria-current={current ? "step" : undefined}>
                <span className="sr-only">
                  {`${t.wizard.titles[i]}: ${current ? t.wizard.stateCurrent : done ? t.wizard.stateDone : t.wizard.stateNext}`}
                </span>
                <span
                  aria-hidden="true"
                  className={`block h-1.5 rounded-full transition-all duration-(--dur-state) ease-out ${
                    current ? "w-6 bg-ink" : done ? "w-1.5 bg-ink/70" : "w-1.5 bg-white/20"
                  }`}
                />
              </li>
            );
          })}
        </ol>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.main
          key={`${step}-${phase}`}
          initial={stepIn.initial}
          animate={stepIn.animate}
          exit={stepIn.exit}
          className={`flex-1 ${column} pt-3 pb-8`}
        >
          {content}
        </motion.main>
      </AnimatePresence>

      {step !== 5 && (
        <div
          className="sticky bottom-0 z-10 pt-3 bg-bg/95 backdrop-blur-md border-t border-line"
          style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 8px)" }}
        >
          <div className={`${column} flex items-center gap-2 ${step < 3 ? "" : "pb-1"}`}>
            {step > 0 && (
              <button type="button" className={iconBtn} aria-label={t.wizard.back} onClick={() => ctx.setStep(step - 1)}>
                <ArrowLeft size={20} aria-hidden="true" />
              </button>
            )}
            {step === 1 ? (
              <>
                <TakeoutLink onOpen={ctx.onOpenTakeout} className={`btn btn-primary flex-1 ${bigBtn}`}>
                  <span>{t.wizard.open.cta}</span>
                  <ArrowSquareOut size={20} aria-hidden="true" />
                </TakeoutLink>
                <button type="button" className={iconBtn} aria-label={t.wizard.next} onClick={() => ctx.setStep(2)}>
                  <ArrowRight size={20} aria-hidden="true" />
                </button>
              </>
            ) : step === 4 ? (
              <button type="button" className={`btn btn-primary flex-1 ${bigBtn}`} disabled={!canStart} onClick={onStart}>
                {t.setup.start}
              </button>
            ) : (
              <button type="button" className={`btn btn-primary flex-1 ${bigBtn}`} onClick={() => ctx.setStep(step + 1)}>
                <span>{step === 0 ? t.wizard.intro.start : step === 3 ? t.wizard.haveFile : t.wizard.next}</span>
                <ArrowRight size={20} aria-hidden="true" />
              </button>
            )}
          </div>
          {step < 3 && (
            <div className={`${column} flex justify-center`}>
              <button type="button" className={linkBtn} onClick={() => ctx.setStep(4)}>
                {t.wizard.haveFile}
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
