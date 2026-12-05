import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowSquareOut, Check, Copy, Export, FileArchive, UploadSimple, X } from "@phosphor-icons/react";
import { AnimatePresence, animate, motion, useReducedMotion } from "motion/react";
import { TakeoutGuideMockup } from "../components/TakeoutGuideMockup";
import { LangSwitch } from "../components/shell/LangSwitch";
import { SwitchRow } from "../components/shell/Switch";
import { Wordmark } from "../components/shell/Wordmark";
import { dict, type Dict } from "../i18n";
import { waiting } from "../lib/persist";
import {
  parseTakeout,
  TakeoutError,
  type ParseStage,
  type TakeoutErrorCode,
  type TakeoutSession,
} from "../lib/takeoutClient";
import type { Lang, WrappedDataset } from "../types/wrapped";

const TAKEOUT_URL = "https://takeout.google.com/settings/takeout/custom/youtube";
const ACCEPT =
  ".zip,.html,.htm,.json,application/zip,application/x-zip-compressed,application/octet-stream,text/html,application/json";
const EASE = [0.23, 1, 0.32, 1] as const;

type Screen = "upload" | "guide" | "processing" | "error" | "warning" | "reveal";
type Stage = ParseStage | "covers";

export interface SetupResult {
  session: TakeoutSession;
  dataset: WrappedDataset;
}

interface Props {
  lang: Lang;
  onChangeLang: (l: Lang) => void;
  entry: "upload" | "guide";
  welcomeBack: boolean;
  coversEnabled: boolean;
  onCovers: (v: boolean) => void;
  onBack: () => void;
  onDone: (r: SetupResult) => void;
}

const isTouch = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
const platform = () => {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && isTouch())) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
};
const returnUrl = () => `${window.location.origin}${window.location.pathname}#wracam`;

export default function SetupFlow(props: Props) {
  const { lang } = props;
  const t = dict(lang);
  const [screen, setScreen] = useState<Screen>(props.entry);
  const [files, setFiles] = useState<File[]>([]);
  const [stage, setStage] = useState<Stage>("unzip");
  const [pct, setPct] = useState(0);
  const [events, setEvents] = useState<number | null>(null);
  const [errorCode, setErrorCode] = useState<TakeoutErrorCode | null>(null);
  const [result, setResult] = useState<SetupResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [waitingSince] = useState(() => waiting.get());
  const touch = useMemo(isTouch, []);
  const os = useMemo(platform, []);
  const mainRef = useRef<HTMLDivElement | null>(null);

  // Move focus to the new screen's heading for screen readers / keyboard users.
  useEffect(() => {
    const h = mainRef.current?.querySelector<HTMLElement>("h1");
    h?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [screen]);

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

  const start = async () => {
    if (!files.length) return;
    releaseSession();
    const ac = new AbortController();
    abortRef.current = ac;
    setScreen("processing");
    setStage(files.some((f) => f.name.toLowerCase().endsWith(".zip")) ? "unzip" : "read");
    setPct(0.02);
    setEvents(null);
    let session: TakeoutSession | null = null;
    try {
      session = await parseTakeout(files, {
        signal: ac.signal,
        onProgress: (p) => {
          setStage(p.stage === "done" ? "compute" : p.stage);
          setPct(props.coversEnabled ? p.pct * 0.85 : p.pct);
          if (p.events) setEvents(p.events);
        },
      });
      let dataset = session.dataset;
      if (props.coversEnabled) {
        setStage("covers");
        const { enrichDatasetInBrowser } = await import("../lib/enrichDatasetBrowser");
        try {
          dataset = await enrichDatasetInBrowser(
            dataset,
            (d, total) => setPct(0.85 + 0.15 * (d / Math.max(1, total))),
            ac.signal
          );
        } catch {
          /* covers are optional; carry on without them (abort is checked below) */
        }
      }
      if (ac.signal.aborted) throw new TakeoutError("aborted");
      setStage("done");
      setPct(1);
      waiting.clear();
      sessionRef.current = session;
      setResult({ session, dataset });
      const months = session.info.coverage?.monthsInYear;
      setScreen(months !== undefined && months < 10 ? "warning" : "reveal");
    } catch (e) {
      if (session && sessionRef.current !== session) session.dispose();
      const code = e instanceof TakeoutError ? e.code : "read-failed";
      if (code === "aborted") {
        if (abortRef.current === ac) setScreen("upload");
        return;
      }
      setErrorCode(code);
      setScreen("error");
    } finally {
      if (abortRef.current === ac) abortRef.current = null;
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setScreen("upload");
  };

  const handOver = (r: SetupResult) => {
    sessionRef.current = null; // the player owns it now
    props.onDone(r);
  };

  const back = () => {
    if (screen === "warning") releaseSession();
    if (screen === "guide" || screen === "error" || screen === "warning") setScreen("upload");
    else props.onBack();
  };

  return (
    <div
      className="min-h-[100dvh] w-full bg-bg text-ink flex flex-col"
      style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      {screen !== "reveal" && (
        <header className="w-full max-w-[1120px] mx-auto h-16 px-4 sm:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            {screen !== "processing" && (
              <button type="button" className="btn btn-ghost btn-icon -ml-2.5" onClick={back} aria-label={t.common.back}>
                <ArrowLeft size={20} aria-hidden="true" />
              </button>
            )}
            <Wordmark size="sm" />
          </div>
          {screen !== "processing" && <LangSwitch lang={lang} onChange={props.onChangeLang} />}
        </header>
      )}

      <div ref={mainRef} className="flex-1 flex flex-col">
        <AnimatePresence mode="wait" initial={false}>
          <motion.main
            key={screen}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="flex-1 flex flex-col"
          >
            {screen === "upload" && (
              <UploadScreen
                t={t}
                files={files}
                setFiles={setFiles}
                welcomeBack={props.welcomeBack || waitingSince !== null}
                waitingSince={waitingSince}
                coversEnabled={props.coversEnabled}
                onCovers={props.onCovers}
                onStart={start}
                onGuide={() => setScreen("guide")}
                touch={touch}
                os={os}
              />
            )}
            {screen === "guide" && <GuideScreen t={t} lang={lang} os={os} onHaveFile={() => setScreen("upload")} />}
            {screen === "processing" && (
              <ProcessingScreen t={t} stage={stage} pct={pct} events={events} covers={props.coversEnabled} onCancel={cancel} />
            )}
            {screen === "error" && errorCode && (
              <ErrorScreen
                t={t}
                code={errorCode}
                onRetry={() => {
                  setFiles([]);
                  setScreen("upload");
                }}
                onGuide={() => setScreen("guide")}
              />
            )}
            {screen === "warning" && result && (
              <WarningScreen
                t={t}
                months={result.session.info.coverage?.monthsInYear ?? 0}
                year={result.dataset.meta.year}
                onContinue={() => setScreen("reveal")}
                onAdd={() => {
                  releaseSession();
                  setScreen("upload");
                }}
              />
            )}
            {screen === "reveal" && result && (
              <RevealScreen t={t} dataset={result.dataset} onDone={() => handOver(result)} />
            )}
          </motion.main>
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ---------------- Upload ---------------- */

function UploadScreen(p: {
  t: Dict;
  files: File[];
  setFiles: (f: File[]) => void;
  welcomeBack: boolean;
  waitingSince: number | null;
  coversEnabled: boolean;
  onCovers: (v: boolean) => void;
  onStart: () => void;
  onGuide: () => void;
  touch: boolean;
  os: "ios" | "android" | "other";
}) {
  const { t, files } = p;
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const totalMb = files.reduce((s, f) => s + f.size, 0) / 1024 / 1024;
  const mins = p.waitingSince ? Math.round((Date.now() - p.waitingSince) / 60000) : null;

  const add = (list: FileList | null) => {
    if (!list?.length) return;
    const merged = [...files];
    for (const f of Array.from(list)) {
      if (!merged.some((m) => m.name === f.name && m.size === f.size)) merged.push(f);
    }
    p.setFiles(merged);
  };

  return (
    <div className="w-full max-w-[560px] mx-auto px-4 sm:px-6 pt-6 sm:pt-12 pb-10 flex flex-col">
      <h1 tabIndex={-1} className="font-display font-bold text-[28px] sm:text-[36px] leading-[1.1] tracking-[-0.02em] outline-none">
        {p.welcomeBack ? t.setup.titleBack : t.setup.title}
      </h1>
      {mins !== null && <p className="mt-2 text-[15px] text-muted">{t.setup.returnLine(t.setup.elapsed(mins))}</p>}

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          add(e.dataTransfer.files);
        }}
        className={`mt-7 relative flex flex-col items-center justify-center text-center gap-2 px-6 rounded-ui-l cursor-pointer transition-colors ${
          files.length ? "py-6" : "py-10 sm:py-14"
        } ${
          drag
            ? "bg-white/[0.07] shadow-[inset_0_0_0_1.5px_var(--color-ink)]"
            : "bg-raised shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:bg-raised-2"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT}
          className="sr-only"
          onChange={(e) => {
            add(e.target.files);
            e.target.value = "";
          }}
        />
        <UploadSimple size={24} aria-hidden="true" className="text-muted" />
        <span className="font-display font-bold text-[17px]">
          {drag ? t.setup.dropActive : p.touch ? t.setup.dropTitleTouch : t.setup.dropTitle}
        </span>
        {!p.touch && !drag && <span className="text-[14px] text-muted">{t.setup.dropOr}</span>}
        {!files.length && <span className="mt-2 text-[13px] leading-snug text-muted max-w-[380px]">{t.setup.dropFormats}</span>}
      </label>

      {files.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1.5" aria-label={t.setup.filesCount(files.length)}>
          {files.map((f) => (
            <li key={f.name + f.size} className="flex items-center gap-3 pl-3.5 pr-1 min-h-[52px] rounded-ui-m bg-raised">
              <FileArchive size={20} aria-hidden="true" className="text-muted shrink-0" />
              <span className="flex-1 min-w-0">
                <span className="block truncate text-[14px] font-semibold">{f.name}</span>
                <span className="block text-[12px] text-muted tnum">
                  {f.size > 1024 * 1024 ? `${(f.size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(f.size / 1024))} KB`}
                </span>
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                aria-label={t.setup.removeFile(f.name)}
                onClick={() => p.setFiles(files.filter((x) => x !== f))}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {p.touch && totalMb > 1200 && <p className="mt-2 text-[13px] text-[#ffb3be]">{t.setup.tooLargeWarn}</p>}

      <div className="mt-6 py-1 border-y border-line">
        <div className="py-3">
          <SwitchRow checked={p.coversEnabled} onChange={p.onCovers} label={t.setup.covers} help={t.setup.coversHelp} />
        </div>
      </div>

      <button type="button" className="btn btn-primary w-full mt-6 !min-h-[52px] !text-[16px]" disabled={!files.length} onClick={p.onStart}>
        {t.setup.start}
      </button>

      <button type="button" onClick={p.onGuide} className="mt-5 self-start text-left text-[15px] font-semibold link-quiet cursor-pointer min-h-[44px]">
        {t.setup.noFile}
      </button>

      <div className="mt-6 flex flex-col gap-2 text-[13px] leading-snug text-muted">
        {!p.touch && <p>{t.setup.phoneHint}</p>}
        {p.touch && p.os !== "android" && <p>{t.setup.iosHint}</p>}
        {p.touch && p.os !== "ios" && <p>{t.setup.androidHint}</p>}
      </div>
    </div>
  );
}

/* ---------------- Guide ---------------- */

function GuideScreen({ t, lang, os, onHaveFile }: { t: Dict; lang: Lang; os: string; onHaveFile: () => void }) {
  const [remembered, setRemembered] = useState(() => waiting.get() !== null);
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function" && isTouch();

  const sendLink = async () => {
    const url = returnUrl();
    if (canShare) {
      try {
        await navigator.share({ title: t.guide.shareTitle, url });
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
    <div className="w-full max-w-[1000px] mx-auto px-4 sm:px-8 pt-6 sm:pt-10 pb-14">
      <h1 tabIndex={-1} className="font-display font-bold text-[28px] sm:text-[36px] leading-[1.1] tracking-[-0.02em] outline-none">
        {t.guide.title}
      </h1>
      <p className="mt-2 text-[16px] text-muted max-w-[560px]">{t.guide.intro}</p>

      <ol className="mt-10 flex flex-col">
        {t.guide.steps.map((s, i) => (
          <li
            key={i}
            id={`guide-step-${i + 1}`}
            className="relative grid grid-cols-[32px_1fr] md:grid-cols-[32px_minmax(0,1fr)_minmax(0,1.15fr)] gap-x-4 sm:gap-x-6 gap-y-4 pb-10"
          >
            <span aria-hidden="true" className="absolute left-[15px] top-9 bottom-1 w-px bg-line" />
            <span className="relative w-8 h-8 rounded-full grid place-items-center font-display font-bold text-[14px] tnum bg-raised shadow-[inset_0_0_0_1px_var(--color-line-strong)]">
              {i + 1}
            </span>
            <div className="pt-0.5">
              <h2 className="font-display font-bold text-[19px] leading-tight">{s.t}</h2>
              <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{s.d}</p>
              {i === 0 && (
                <a href={TAKEOUT_URL} target="_blank" rel="noopener noreferrer" className="btn btn-primary mt-4">
                  <span>{t.guide.openTakeout}</span>
                  <ArrowSquareOut size={18} aria-hidden="true" />
                </a>
              )}
            </div>
            <div className="col-start-2 md:col-start-3">
              <TakeoutGuideMockup step={i as 0 | 1 | 2} lang={lang} />
            </div>
          </li>
        ))}
        <li className="grid grid-cols-[32px_1fr] md:grid-cols-[32px_minmax(0,1fr)_minmax(0,1.15fr)] gap-x-4 sm:gap-x-6 gap-y-4">
          <span className="w-8 h-8 rounded-full grid place-items-center bg-ink text-bg">
            <Check size={16} weight="bold" aria-hidden="true" />
          </span>
          <div className="pt-0.5">
            <h2 className="font-display font-bold text-[19px] leading-tight">{t.guide.nowTitle}</h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{t.guide.nowBody}</p>
            {isTouch() && (
              <p className="mt-2 text-[13px] leading-snug text-muted">{os === "android" ? t.setup.androidHint : t.setup.iosHint}</p>
            )}

            <div className="mt-5 flex flex-col gap-1">
              <SwitchRow
                checked={remembered}
                onChange={(v) => {
                  setRemembered(v);
                  if (v) waiting.set();
                  else waiting.clear();
                }}
                label={t.guide.remember}
                help={remembered ? t.guide.remembered : undefined}
              />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className="btn btn-quiet" onClick={sendLink}>
                {copied ? <Check size={18} aria-hidden="true" /> : canShare ? <Export size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
                <span>{copied ? t.common.copied : canShare ? t.guide.sendLink : t.guide.copyLink}</span>
              </button>
              <button type="button" className="btn btn-ghost" onClick={onHaveFile}>
                {t.guide.haveFile}
              </button>
            </div>
          </div>
          <div className="col-start-2 md:col-start-3">
            <TakeoutGuideMockup step={3} lang={lang} />
          </div>
        </li>
      </ol>
    </div>
  );
}

/* ---------------- Processing ---------------- */

function ProcessingScreen({
  t,
  stage,
  pct,
  events,
  covers,
  onCancel,
}: {
  t: Dict;
  stage: Stage;
  pct: number;
  events: number | null;
  covers: boolean;
  onCancel: () => void;
}) {
  const order: Stage[] = covers ? ["unzip", "read", "compute", "covers"] : ["unzip", "read", "compute"];
  const cur = stage === "done" ? order.length : order.indexOf(stage);
  const label = stage === "done" ? t.processing.stages.done : t.processing.stages[stage];

  return (
    <div className="flex-1 w-full max-w-[440px] mx-auto px-4 sm:px-6 flex flex-col justify-center pb-24">
      <h1 tabIndex={-1} className="font-display font-bold text-[28px] sm:text-[32px] tracking-[-0.02em] outline-none">
        {t.processing.title}
      </h1>
      <p className="sr-only" aria-live="polite">
        {label}
      </p>

      <div
        className="mt-6 h-1.5 w-full rounded-full bg-white/10 overflow-hidden"
        role="progressbar"
        aria-label={t.processing.progressLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct * 100)}
        aria-valuetext={label}
      >
        <div
          className="h-full rounded-full bg-accent origin-left transition-transform duration-500 ease-out"
          style={{ transform: `scaleX(${Math.max(0.03, pct)})` }}
        />
      </div>

      <ol className="mt-7 flex flex-col gap-3">
        {order.map((s, i) => {
          const done = i < cur;
          const active = i === cur;
          return (
            <li key={s} className={`flex items-center gap-3 text-[15px] ${active ? "text-ink font-semibold" : done ? "text-ink/80" : "text-muted/70"}`}>
              <span aria-hidden="true" className="w-5 h-5 grid place-items-center shrink-0">
                {done ? (
                  <Check size={16} weight="bold" />
                ) : (
                  <span className={`w-1.5 h-1.5 rounded-full ${active ? "bg-ink" : "bg-white/25"}`} />
                )}
              </span>
              <span>
                {t.processing.stages[s as keyof typeof t.processing.stages]}
                {s === "read" && events !== null && (done || active) && (
                  <span className="text-muted font-normal tnum"> · {t.processing.events(events)}</span>
                )}
              </span>
            </li>
          );
        })}
      </ol>

      <p className="mt-8 text-[13px] text-muted">{t.processing.stillLocal}</p>
      <button type="button" className="btn btn-quiet self-start mt-4" onClick={onCancel}>
        {t.processing.cancel}
      </button>
    </div>
  );
}

/* ---------------- Error / warning ---------------- */

function ErrorScreen({ t, code, onRetry, onGuide }: { t: Dict; code: TakeoutErrorCode; onRetry: () => void; onGuide: () => void }) {
  const e = t.errors[code];
  const [copied, setCopied] = useState(false);
  const secondary = () => {
    if (code === "too-large") {
      navigator.clipboard
        ?.writeText(returnUrl())
        .then(() => setCopied(true))
        .catch(() => undefined);
      return;
    }
    onGuide();
    if (code === "no-history") {
      window.setTimeout(() => document.getElementById("guide-step-2")?.scrollIntoView({ block: "start" }), 250);
    }
  };
  return (
    <div className="flex-1 w-full max-w-[480px] mx-auto px-4 sm:px-6 flex flex-col justify-center pb-24" role="alert">
      <h1 tabIndex={-1} className="font-display font-bold text-[26px] sm:text-[30px] leading-tight tracking-[-0.02em] outline-none">
        {e.t}
      </h1>
      <p className="mt-3 text-[16px] leading-relaxed text-muted">{e.d}</p>
      <div className="mt-7 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          {t.errors.tryAnother}
        </button>
        {e.action && (
          <button type="button" className="btn btn-quiet" onClick={secondary}>
            {copied ? t.common.copied : e.action}
          </button>
        )}
      </div>
    </div>
  );
}

function WarningScreen({
  t,
  months,
  year,
  onContinue,
  onAdd,
}: {
  t: Dict;
  months: number;
  year: number;
  onContinue: () => void;
  onAdd: () => void;
}) {
  return (
    <div className="flex-1 w-full max-w-[480px] mx-auto px-4 sm:px-6 flex flex-col justify-center pb-24">
      <h1 tabIndex={-1} className="font-display font-bold text-[26px] sm:text-[30px] leading-tight tracking-[-0.02em] outline-none">
        {t.warning.title}
      </h1>
      <p className="mt-3 text-[16px] leading-relaxed text-ink">{t.warning.months(months, year)}</p>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">{t.warning.hint}</p>
      <div className="mt-7 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={onContinue}>
          {t.warning.showAnyway}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onAdd}>
          {t.warning.addParts}
        </button>
      </div>
    </div>
  );
}

/* ---------------- Reveal ---------------- */

function RevealScreen({ t, dataset, onDone }: { t: Dict; dataset: WrappedDataset; onDone: () => void }) {
  const reduced = useReducedMotion();
  const target = Math.round(dataset.overview.listened_minutes);
  const [value, setValue] = useState(reduced ? target : 0);
  const [ready, setReady] = useState(Boolean(reduced));
  const doneRef = useRef(false);
  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone();
  };

  useEffect(() => {
    if (reduced) {
      const h = window.setTimeout(finish, 1800);
      return () => window.clearTimeout(h);
    }
    const ctrl = animate(0, target, {
      duration: 1.4,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setValue(Math.round(v)),
      onComplete: () => setReady(true),
    });
    const h = window.setTimeout(finish, 2900);
    return () => {
      ctrl.stop();
      window.clearTimeout(h);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " " || e.key === "Escape") finish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const year = dataset.meta.year;
  const finalText = t.num(target);

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6 text-center cursor-pointer select-none" onClick={finish}>
      <h1 tabIndex={-1} className="outline-none" aria-label={t.reveal.aria(finalText, year)}>
        <span aria-hidden="true" className="block font-display font-extrabold tnum tracking-[-0.04em] leading-none text-[clamp(72px,18vw,180px)]">
          {t.num(value)}
        </span>
        <span aria-hidden="true" className="block mt-3 text-[17px] sm:text-[19px] text-muted">
          {t.reveal.unit(year)}
        </span>
      </h1>
      <motion.p
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: ready ? 1 : 0, y: ready ? 0 : 6 }}
        transition={{ duration: 0.3, ease: EASE }}
        className="mt-10 font-display font-bold text-[22px]"
        aria-hidden="true"
      >
        {t.reveal.ready}
      </motion.p>
      <button
        type="button"
        className="btn btn-ghost mt-6"
        onClick={(e) => {
          e.stopPropagation();
          finish();
        }}
      >
        {t.reveal.skip}
      </button>
    </div>
  );
}
