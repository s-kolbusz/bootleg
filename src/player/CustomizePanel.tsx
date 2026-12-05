import { useEffect, useRef } from "react";
import { Check, X } from "@phosphor-icons/react";
import { SwitchRow } from "../components/shell/Switch";
import type { Dict } from "../i18n";
import { COLORWAY_OPTIONS } from "../theme/colorways";
import type { ColorwayId, Lang, Tone } from "../types/wrapped";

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
}

function Label({ children, htmlFor }: { children: string; htmlFor?: string }) {
  const cls = "block text-[13px] font-semibold text-muted mb-2";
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
      <header className="shrink-0 flex items-center justify-between pl-5 pr-2.5 pt-3 pb-1">
        <h2
          id="customize-title"
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-[19px] font-bold tracking-[-0.01em] outline-none"
        >
          {t.customize.title}
        </h2>
        <button type="button" className="btn btn-ghost btn-icon" onClick={p.onClose} aria-label={t.common.close}>
          <X size={20} aria-hidden="true" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto studio-scroll px-5 pb-6 pt-2 flex flex-col gap-6">
        <div>
          <Label>{t.customize.tone}</Label>
          <div className="seg w-full" role="group" aria-label={t.customize.tone}>
            {(
              [
                ["roast", t.customize.toneRoast],
                ["classic", t.customize.toneClassic],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" className="flex-1" aria-pressed={p.tone === id} onClick={() => p.onTone(id)}>
                {label}
              </button>
            ))}
          </div>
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
          <p id="customize-name-help" className="text-[13px] text-muted mt-1.5">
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
                  className={`min-h-[44px] flex items-center gap-2 px-2.5 rounded-ui-s text-[13px] font-semibold text-left cursor-pointer transition-colors ${
                    on ? "bg-white/10 text-ink shadow-[inset_0_0_0_1px_var(--color-line-strong)]" : "text-muted hover:bg-white/5"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    style={{ background: cw.swatch }}
                    className="grid place-items-center w-5 h-5 rounded-full shrink-0 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]"
                  >
                    {on && <Check size={11} weight="bold" className="text-black/80 mix-blend-normal" />}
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

        <div>
          <Label>{t.customize.language}</Label>
          <div className="seg" role="group" aria-label={t.customize.language}>
            {(
              [
                ["pl", "Polski"],
                ["en", "English"],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" lang={id} aria-pressed={p.lang === id} onClick={() => p.onLang(id)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
