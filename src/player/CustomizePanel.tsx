import { useEffect, useRef } from "react";
import { Check } from "@phosphor-icons/react";
import { PanelHeader } from "../components/shell/PanelHeader";
import { Segmented } from "../components/shell/Segmented";
import { SwitchRow } from "../components/shell/Switch";
import type { Dict } from "../i18n";
import type { PoolEntry } from "../lib/cards/pool";
import type { Choices, EnrichState } from "../lib/takeoutClient";
import { COLORWAY_OPTIONS } from "../theme/colorways";
import type { ColorwayId, Lang, Tone } from "../types/wrapped";

/** Year switch and channel exclusions of the user's own result. */
export interface EditsProp {
  /** idle/loading: not known yet; missing: the kept result cannot be loaded, a new upload is needed. */
  status: "idle" | "loading" | "missing" | "ready";
  choices: Choices | null;
  busy: boolean;
  /** The background photo-and-genre run after a year switch; null = none. */
  enrich: EnrichState | null;
  /** Channel exclusions only matter while regular-YouTube music is counted. */
  regularYtOn: boolean;
  load: () => void;
  onYear: (year: number) => void;
  onChannel: (id: string, counted: boolean) => void;
  onNewFile: () => void;
  /** The saved cards predate the new card types and no file is stored to rebuild them (spec etap 3, ch. 8). */
  newCardsNeedFile?: boolean;
}

interface Props {
  t: Dict;
  onClose: () => void;
  tone: Tone;
  onTone: (t: Tone) => void;
  name: string;
  onName: (n: string) => void;
  colorwayId: ColorwayId;
  onColorway: (c: ColorwayId) => void;
  lang: Lang;
  onLang: (l: Lang) => void;
  /** null = hide (demo) */
  regularYt: null | {
    on: boolean;
    plays: number;
    available: boolean;
    busy: boolean;
    onChange: (v: boolean) => void;
  };
  /** null = hide (demo) */
  edits: EditsProp | null;
  /** Customize → Cards: every middle card in story order. */
  cards: CardsProp;
}

export interface CardsProp {
  pool: PoolEntry[];
  /** Cards the pool picks on its own (threshold plus top-up to the minimum). */
  auto: Set<string>;
  /** The cards being shown now, intro and summary included. */
  shown: string[];
  onToggle: (id: string, on: boolean) => void;
  /** Back to the automatic choice. */
  onReset: () => void;
}

function Label({ children, htmlFor }: { children: string; htmlFor?: string }) {
  const cls = "block text-[14px] font-semibold text-muted mb-2";
  return htmlFor ? (
    <label htmlFor={htmlFor} className={cls}>
      {children}
    </label>
  ) : (
    <div className={cls}>{children}</div>
  );
}

/**
 * Non-modal panel: the real card stays visible next to it (desktop) or above it
 * (phone), so every change is previewed live.
 */
export function CustomizePanel(p: Props) {
  const { t } = p;
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const load = p.edits?.load;
  useEffect(() => {
    load?.();
  }, [load]);

  return (
    <section
      aria-labelledby="customize-title"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          p.onClose();
        }
      }}
      className="flex flex-col min-h-0 h-full"
    >
      <PanelHeader id="customize-title" title={t.customize.title} closeLabel={t.common.close} onClose={p.onClose} titleRef={headingRef} />

      <div className="min-h-0 flex-1 overflow-y-auto studio-scroll px-5 pb-6 pt-2 flex flex-col gap-6">
        <div>
          <Label>{t.customize.tone}</Label>
          <Segmented
            fill
            label={t.customize.tone}
            value={p.tone}
            onChange={p.onTone}
            options={[
              { id: "roast", label: t.customize.toneRoast },
              { id: "classic", label: t.customize.toneClassic },
            ]}
          />
        </div>

        <div>
          <Label htmlFor="customize-name">{t.customize.name}</Label>
          <input
            id="customize-name"
            className="field"
            type="text"
            maxLength={24}
            autoComplete="given-name"
            value={p.name}
            placeholder={t.customize.namePlaceholder}
            onChange={(e) => p.onName(e.target.value)}
            aria-describedby="customize-name-help"
          />
          <p id="customize-name-help" className="text-[13px] leading-snug text-muted mt-1.5 text-pretty">
            {t.customize.nameHelp}
          </p>
        </div>

        <div>
          <Label>{t.customize.palette}</Label>
          <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={t.customize.palette}>
            {COLORWAY_OPTIONS.map((cw) => {
              const on = cw.id === p.colorwayId;
              return (
                <button
                  key={cw.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => p.onColorway(cw.id)}
                  className={`press min-w-0 min-h-[44px] flex items-center gap-2.5 px-3 rounded-ui-s text-[14px] font-semibold text-left ${
                    on ? "bg-white/10 text-ink shadow-[inset_0_0_0_1px_var(--color-line-strong)]" : "text-muted hover:bg-white/5 hover:text-ink"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    style={{ background: cw.swatch }}
                    className="grid place-items-center w-5 h-5 rounded-full shrink-0 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]"
                  >
                    {on && <Check size={12} weight="bold" className="text-black/80" />}
                  </span>
                  <span className="truncate">{t.customize.paletteNames[cw.id]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {p.regularYt && p.regularYt.plays > 0 && (
          <div>
            <SwitchRow
              checked={p.regularYt.on}
              disabled={!p.regularYt.available || p.regularYt.busy}
              onChange={p.regularYt.onChange}
              label={t.customize.regularYt}
              help={
                p.regularYt.busy
                  ? t.customize.recomputing
                  : p.regularYt.available
                    ? t.customize.regularYtHelp(p.regularYt.plays)
                    : t.customize.regularYtUnavailable
              }
            />
          </div>
        )}

        {p.edits && <EditSections t={t} e={p.edits} />}

        <CardsSection t={t} c={p.cards} />

        <div>
          <Label>{t.customize.language}</Label>
          <Segmented
            label={t.customize.language}
            value={p.lang}
            onChange={p.onLang}
            options={[
              { id: "pl", label: "Polski", lang: "pl" },
              { id: "en", label: "English", lang: "en" },
            ]}
          />
        </div>
      </div>
    </section>
  );
}

const WORKING: EnrichState["phase"][] = ["artists", "tracks", "videos", "waiting-queue"];

function EditSections({ t, e }: { t: Dict; e: EditsProp }) {
  if (e.status === "missing") {
    return (
      <div>
        <p className="text-[13px] leading-snug text-muted text-pretty mb-2">
          {t.customize.reupload}
          {e.newCardsNeedFile && <span className="block mt-1">{t.customize.reuploadNewCards}</span>}
        </p>
        <button type="button" className="btn btn-quiet" onClick={e.onNewFile}>
          {t.customize.reuploadButton}
        </button>
      </div>
    );
  }
  const c = e.choices;
  if (e.status !== "ready" || !c) {
    return e.status === "loading" ? <p className="text-[13px] text-muted">{t.customize.loading}</p> : null;
  }
  const enrichNote = e.enrich ? (WORKING.includes(e.enrich.phase) ? t.customize.enriching : e.enrich.phase === "waiting-limit" ? t.customize.enrichLater : null) : null;
  return (
    <>
      {c.years.length > 1 && (
        <div>
          <Label>{t.customize.year}</Label>
          <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={t.customize.year}>
            {c.years.map(({ year }) => {
              const on = year === c.year;
              return (
                <button
                  key={year}
                  type="button"
                  aria-pressed={on}
                  disabled={e.busy}
                  onClick={() => !on && e.onYear(year)}
                  className={`press min-h-[44px] px-2 rounded-ui-s text-[14px] font-semibold tabular-nums disabled:opacity-50 ${
                    on ? "bg-white/10 text-ink shadow-[inset_0_0_0_1px_var(--color-line-strong)]" : "text-muted hover:bg-white/5 hover:text-ink"
                  }`}
                >
                  {year}
                </button>
              );
            })}
          </div>
          <p className="text-[13px] leading-snug text-muted mt-1.5 text-pretty" aria-live="polite">
            {e.busy ? t.customize.recomputing : enrichNote ?? t.customize.yearHelp}
          </p>
        </div>
      )}

      {e.regularYtOn && c.channels.length > 0 && (
        <div>
          <Label>{t.customize.channels}</Label>
          <p className="text-[13px] leading-snug text-muted mb-2 text-pretty">{t.customize.channelsHelp}</p>
          <div className="flex flex-col gap-1">
            {c.channels.map((ch) => (
              <SwitchRow
                key={ch.id}
                checked={!ch.excluded}
                disabled={e.busy}
                onChange={(counted) => e.onChannel(ch.id, counted)}
                label={ch.name}
                help={t.customize.channelPlays(ch.plays, c.year)}
              />
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function CardsSection({ t, c }: { t: Dict; c: CardsProp }) {
  const reasonOf = (key: string | null) => (key ? t.customize.cardReasons[key] ?? "" : "");
  const shownMiddle = c.pool.filter((e) => c.shown.includes(e.id)).length;
  // switched by hand this year: shown differs from the automatic choice
  const isManual = (id: string) => c.auto.has(id) !== c.shown.includes(id);
  const anyManual = c.pool.some((e) => e.hasData && isManual(e.id));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 mb-2">
        <Label>{t.customize.cards}</Label>
        <span className="text-[13px] text-muted tabular-nums">{t.customize.cardsCount(shownMiddle, c.pool.length)}</span>
      </div>
      <p className="text-[13px] leading-snug text-muted mb-3 text-pretty">{t.customize.cardsHelp}</p>
      <ul className="flex flex-col divide-y divide-white/10 border-y border-white/10" role="group" aria-label={t.customize.cards}>
        {c.pool.map((e) => {
          const title = t.slideTitles[e.id] ?? e.id;
          const at = c.shown.indexOf(e.id);
          const on = at >= 0;
          const manual = isManual(e.id);
          const help = !e.hasData
            ? reasonOf(e.reason) || t.customize.cardNoData
            : manual
              ? on
                ? t.customize.cardOnByYou
                : t.customize.cardOffByYou
              : on
                ? e.interest < 1
                  ? t.customize.cardTopUp
                  : ""
                : reasonOf(e.reason);
          const body = (
            <>
              <span
                aria-hidden="true"
                className={`w-7 shrink-0 text-[13px] font-semibold tabular-nums ${on ? "text-ink" : "text-muted/60"}`}
              >
                {on ? String(at + 1).padStart(2, "0") : "–"}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block font-display font-bold text-[15px] ${on ? "text-ink" : "text-muted"}`}>{title}</span>
                {help && <span className="block text-[13px] leading-snug text-muted mt-0.5">{help}</span>}
              </span>
            </>
          );
          return (
            <li key={e.id}>
              {e.hasData ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => c.onToggle(e.id, !on)}
                  className="w-full min-h-[52px] py-2 flex items-center gap-3 text-left cursor-pointer"
                >
                  {body}
                  <span className="switch-track" aria-hidden="true" />
                </button>
              ) : (
                <div className="w-full min-h-[52px] py-2 flex items-center gap-3 opacity-60">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      {anyManual && (
        <button
          type="button"
          onClick={c.onReset}
          className="mt-3 min-h-[44px] text-[14px] font-semibold text-ink underline underline-offset-4 cursor-pointer"
        >
          {t.customize.cardsReset}
        </button>
      )}
    </div>
  );
}
