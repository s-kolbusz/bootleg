import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { motion } from "motion/react";
import { T } from "../../lib/motion";

export interface SegOption<V extends string> {
  id: V;
  label: ReactNode;
  /** Language of the label, when it differs from the page (e.g. "Polski"). */
  lang?: string;
}

interface Props<V extends string> {
  value: V;
  onChange: (v: V) => void;
  options: readonly SegOption<V>[];
  label: string;
  /** Stretch to the container; each option gets room in proportion to its label. */
  fill?: boolean;
  size?: "md" | "sm";
  disabled?: boolean;
  className?: string;
  /** Render as a tablist (arrow keys move between tabs) that controls `panelId`. */
  tabs?: { idPrefix: string; panelId: string };
}

/**
 * The one segmented control of the shell. The selected thumb slides between
 * options; every option is the same height, also when a long label wraps.
 */
export function Segmented<V extends string>(p: Props<V>) {
  const uid = useId();
  const refs = useRef(new Map<V, HTMLButtonElement | null>());

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!p.tabs || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
    e.preventDefault();
    const i = p.options.findIndex((o) => o.id === p.value);
    const next = p.options[(i + (e.key === "ArrowRight" ? 1 : p.options.length - 1)) % p.options.length].id;
    p.onChange(next);
    refs.current.get(next)?.focus();
  };

  return (
    <div
      role={p.tabs ? "tablist" : "group"}
      aria-label={p.label}
      onKeyDown={onKey}
      className={`seg ${p.fill ? "seg-fill" : ""} ${p.size === "sm" ? "seg-sm" : ""} ${p.className ?? ""}`}
    >
      {p.options.map((o) => {
        const on = o.id === p.value;
        return (
          <button
            key={o.id}
            ref={(el) => {
              refs.current.set(o.id, el);
            }}
            type="button"
            lang={o.lang}
            disabled={p.disabled}
            onClick={() => p.onChange(o.id)}
            {...(p.tabs
              ? {
                  role: "tab",
                  id: `${p.tabs.idPrefix}-${o.id}`,
                  "aria-selected": on,
                  "aria-controls": p.tabs.panelId,
                  tabIndex: on ? 0 : -1,
                }
              : { "aria-pressed": on })}
          >
            {on && <motion.span layoutId={uid} aria-hidden="true" className="seg-thumb" transition={T.state} />}
            <span className="seg-label">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
