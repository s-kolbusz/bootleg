import { useId, useMemo, useState } from "react";
import type { Dict } from "../../i18n";
import { Collapse } from "../shell/Collapse";

export interface Bar {
  key: string;
  /** Axis label (short). Empty = no tick under this bar. */
  tick: string;
  /** Full label for the tooltip and the table. */
  label: string;
  value: number;
}

/** Marks: one neutral hue, the peak in ink. Non-text contrast ≥ 3:1 on the shell background. */
const BAR = "#6c6b77";
const BAR_HOVER = "#a3a2ae";
const PEAK = "#f5f4f0";

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const m = v / p;
  const step = m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10;
  return step * p;
}

/**
 * Single-series column chart in plain HTML: hairline grid, 3 ticks, capped bar
 * width with a 4px rounded top, the peak highlighted and labelled, a hover
 * tooltip, and a table view for keyboard and screen-reader users.
 */
export function BarChart({
  t,
  title,
  bars,
  height = 168,
}: {
  t: Dict;
  title: string;
  bars: Bar[];
  height?: number;
}) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const peakIdx = useMemo(() => bars.reduce((best, b, i) => (b.value > bars[best].value ? i : best), 0), [bars]);
  const top = niceMax(Math.max(1, ...bars.map((b) => b.value)));
  const ticks = [top, top / 2, 0];
  const compact = useMemo(() => new Intl.NumberFormat(t.locale, { notation: "compact", maximumFractionDigits: 1 }), [t.locale]);
  const peak = bars[peakIdx];

  return (
    <figure className="surface p-4 sm:p-5 flex flex-col">
      <figcaption className="flex items-baseline justify-between gap-x-3 gap-y-0.5 flex-wrap">
        <span className="font-display font-bold text-[16px]">{title}</span>
        {peak && <span className="text-[13px] text-muted tnum">{t.stats.peak(peak.label)}</span>}
      </figcaption>

      <div
        className="relative mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2"
        role="img"
        aria-label={`${title}. ${peak ? t.stats.barValue(peak.label, t.num(peak.value)) : ""}`}
      >
        {/* y ticks */}
        <div className="relative w-[46px] tnum text-[11px] text-muted text-right" style={{ height }} aria-hidden="true">
          {ticks.map((v, i) => (
            <span key={i} className="absolute right-0 -translate-y-1/2 leading-none" style={{ top: `${(i / (ticks.length - 1)) * 100}%` }}>
              {compact.format(v)}
            </span>
          ))}
        </div>

        <div className="relative" style={{ height }} onPointerLeave={() => setHover(null)} aria-hidden="true">
          {ticks.map((_, i) => (
            <span
              key={i}
              className={`absolute left-0 right-0 h-px ${i === ticks.length - 1 ? "bg-white/25" : "bg-white/[0.07]"}`}
              style={{ top: `${(i / (ticks.length - 1)) * 100}%` }}
            />
          ))}
          <div className="absolute inset-0 flex items-end">
            {bars.map((b, i) => {
              const h = (b.value / top) * height;
              const isPeak = i === peakIdx;
              const on = hover === i;
              return (
                <div
                  key={b.key}
                  className="relative flex-1 h-full flex items-end justify-center"
                  onPointerEnter={() => setHover(i)}
                  onPointerDown={() => setHover(i)}
                >
                  <span
                    className="block w-[min(24px,72%)] rounded-t-[4px] transition-colors duration-(--dur-press) ease-out"
                    style={{ height: Math.max(b.value > 0 ? 2 : 0, h), background: isPeak ? PEAK : on ? BAR_HOVER : BAR }}
                  />
                  {isPeak && hover === null && (
                    <span className="absolute left-1/2 -translate-x-1/2 text-[11px] font-semibold tnum whitespace-nowrap" style={{ bottom: h + 4 }}>
                      {compact.format(b.value)}
                    </span>
                  )}
                  {on && (
                    <span
                      className="absolute z-10 left-1/2 -translate-x-1/2 px-2.5 py-1.5 rounded-ui-s bg-[#26262e] shadow-[0_6px_20px_rgba(0,0,0,0.5),inset_0_0_0_1px_var(--color-line-strong)] whitespace-nowrap text-[12px] leading-tight pointer-events-none"
                      style={{ bottom: Math.min(height - 8, h + 8) }}
                    >
                      <span className="block text-muted">{b.label}</span>
                      <span className="block font-semibold tnum">{t.stats.plays(b.value)}</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* x ticks */}
        <span />
        <div className="flex mt-1.5" aria-hidden="true">
          {bars.map((b, i) => (
            <span key={b.key} className={`flex-1 text-center text-[11px] tnum whitespace-nowrap ${i === peakIdx ? "text-ink font-semibold" : "text-muted"}`}>
              {b.tick}
            </span>
          ))}
        </div>
      </div>

      <button
        type="button"
        className="self-start mt-3 -mb-1 min-h-[44px] text-[14px] font-semibold link-quiet"
        aria-expanded={table}
        aria-controls={`${id}-table`}
        onClick={() => setTable((v) => !v)}
      >
        {table ? t.stats.hideTable : t.stats.showTable}
      </button>
      <Collapse id={`${id}-table`} open={table}>
        <div className="mt-2 max-h-[260px] overflow-y-auto studio-scroll">
          <table className="w-full text-[13px] tnum">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr className="text-muted text-left">
                <th scope="col" className="font-semibold py-1.5">{t.stats.colLabel}</th>
                <th scope="col" className="font-semibold py-1.5 text-right">{t.stats.colPlays}</th>
              </tr>
            </thead>
            <tbody>
              {bars.map((b) => (
                <tr key={b.key} className="border-t border-line">
                  <th scope="row" className="font-normal text-left py-1.5">{b.label}</th>
                  <td className="text-right py-1.5">{t.num(b.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Collapse>
    </figure>
  );
}
