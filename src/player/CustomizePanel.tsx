import { useEffect, useRef } from "react";
import { Check } from "@phosphor-icons/react";
import { PanelHeader } from "../components/shell/PanelHeader";
import { Segmented } from "../components/shell/Segmented";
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
