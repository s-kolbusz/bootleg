import { useEffect, useRef, useState } from "react";
import { Check } from "@phosphor-icons/react";
import { animate, motion, useReducedMotion } from "motion/react";
import type { Dict } from "../i18n";
import { EASE, T } from "../lib/motion";
import type { EnrichState, ParseStage, TakeoutErrorCode } from "../lib/takeoutClient";
import type { WrappedDataset } from "../types/wrapped";

export type Stage = ParseStage | "covers";

const H = "font-display font-bold text-[24px] sm:text-[28px] leading-tight tracking-[-0.02em] text-balance";

/* ---------------- Processing ---------------- */

export function ProcessingScreen({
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
    <div className="flex flex-col max-w-[440px]">
      <h2 tabIndex={-1} data-step-focus className={H}>
        {t.processing.title}
      </h2>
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
          className="h-full rounded-full bg-accent origin-left transition-transform duration-(--dur-panel) ease-out"
          style={{ transform: `scaleX(${Math.max(0.03, pct)})` }}
        />
      </div>

      <ol className="mt-6 flex flex-col gap-3">
        {order.map((s, i) => {
          const done = i < cur;
          const active = i === cur;
          return (
            <li key={s} className={`flex items-center gap-3 text-[15px] transition-colors duration-(--dur-state) ease-out ${active ? "text-ink font-semibold" : done ? "text-ink/80" : "text-muted"}`}>
              <span aria-hidden="true" className="w-5 h-5 grid place-items-center shrink-0">
                {done ? <Check size={16} weight="bold" /> : <span className={`w-1.5 h-1.5 rounded-full ${active ? "bg-ink" : "bg-white/25"}`} />}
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

      <p className="mt-7 text-[14px] text-muted text-pretty">{t.processing.stillLocal}</p>
      <button type="button" className="btn btn-lg btn-quiet self-start mt-4" onClick={onCancel}>
        {t.processing.cancel}
      </button>
    </div>
  );
}

/* ---------------- Error / warning ---------------- */

export function ErrorScreen({
  t,
  code,
  onRetry,
  onSecondary,
  copied,
}: {
  t: Dict;
  code: TakeoutErrorCode;
  onRetry: () => void;
  onSecondary: () => void;
  copied: boolean;
}) {
  const e = t.errors[code];
  return (
    <div className="flex flex-col max-w-[480px]" role="alert">
      <h2 tabIndex={-1} data-step-focus className={H}>
        {e.t}
      </h2>
      <p className="mt-3 text-[16px] leading-relaxed text-muted text-pretty">{e.d}</p>
      <div className="mt-6 flex flex-col sm:flex-row sm:flex-wrap gap-2.5">
        <button type="button" className="btn btn-lg btn-primary" onClick={onRetry}>
          {t.errors.tryAnother}
        </button>
        {e.action && (
          <button type="button" className="btn btn-lg btn-quiet" onClick={onSecondary}>
            {copied ? t.common.copied : e.action}
          </button>
        )}
      </div>
    </div>
  );
}

export function WarningScreen({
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
    <div className="flex flex-col max-w-[480px]">
      <h2 tabIndex={-1} data-step-focus className={H}>
        {t.warning.title}
      </h2>
      <p className="mt-3 text-[16px] leading-relaxed text-ink text-pretty tnum">{t.warning.months(months, year)}</p>
      <p className="mt-2 text-[15px] leading-relaxed text-muted text-pretty">{t.warning.hint}</p>
      <div className="mt-6 flex flex-col sm:flex-row sm:flex-wrap gap-2.5">
        <button type="button" className="btn btn-lg btn-primary" onClick={onContinue}>
          {t.warning.showAnyway}
        </button>
        <button type="button" className="btn btn-lg btn-quiet" onClick={onAdd}>
          {t.warning.addParts}
        </button>
      </div>
    </div>
  );
}

/* ---------------- Reveal ---------------- */

export function RevealScreen({ t, dataset, onDone }: { t: Dict; dataset: WrappedDataset; onDone: () => void }) {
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
      ease: EASE.out,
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
    <div className="flex-1 min-h-[100dvh] flex flex-col items-center justify-center px-6 text-center cursor-pointer select-none" onClick={finish}>
      <h1 tabIndex={-1} data-step-focus aria-label={t.reveal.aria(finalText, year)}>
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
        transition={T.state}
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

/* ---------------- Enrichment waiting (spec W9, E6/E7) ---------------- */

export function EnrichWaitScreen({
  t,
  state,
  onShowNow,
  onRetry,
  onCancel,
}: {
  t: Dict;
  state: EnrichState;
  onShowNow: () => void;
  onRetry: () => void;
  onCancel: () => void;
}) {
  const e = t.enrich;
  const resetsAt = state.resetsAt ? new Date(state.resetsAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : "";
  const title = state.phase === "waiting-limit" ? e.limitTitle : state.phase === "error" ? e.errorTitle : e.queueTitle;
  const body =
    state.phase === "waiting-limit" ? e.limitBody(resetsAt) : state.phase === "error" ? e.errorBody : e.queueBody(Math.max(1, Math.round((state.etaSec ?? 60) / 60)));
  const pct = state.total > 0 ? state.done / state.total : 0;
  return (
    <div className="flex flex-col max-w-[440px]">
      <h2 tabIndex={-1} data-step-focus className={H}>
        {title}
      </h2>
      <p className="mt-3 text-[15px] text-ink/80 text-pretty" aria-live="polite">
        {body}
      </p>
      {state.total > 0 && (
        <>
          <div
            className="mt-6 h-1.5 w-full rounded-full bg-white/10 overflow-hidden"
            role="progressbar"
            aria-label={t.processing.progressLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pct * 100)}
          >
            <div className="h-full rounded-full bg-accent origin-left" style={{ transform: `scaleX(${Math.max(0.03, pct)})` }} />
          </div>
          <p className="mt-3 text-[14px] text-muted tnum">{e.progress(state.done, state.total)}</p>
        </>
      )}
      <p className="mt-6 text-[14px] text-muted text-pretty">{e.minutesNote}</p>
      <div className="mt-5 flex flex-wrap gap-3">
        {state.phase === "error" && (
          <button type="button" className="btn btn-lg btn-primary" onClick={onRetry}>
            {e.retry}
          </button>
        )}
        <button type="button" className={state.phase === "error" ? "btn btn-lg btn-quiet" : "btn btn-lg btn-primary"} onClick={onShowNow}>
          {e.showNow}
        </button>
        <button type="button" className="btn btn-lg btn-quiet" onClick={onCancel}>
          {t.processing.cancel}
        </button>
      </div>
    </div>
  );
}
