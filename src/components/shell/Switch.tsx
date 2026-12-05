import type { ReactNode } from "react";

/** A full-row switch: label + optional help text, 44px+ target. */
export function SwitchRow({
  checked,
  onChange,
  label,
  help,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  help?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="w-full min-h-[44px] flex items-center justify-between gap-4 text-left cursor-pointer disabled:cursor-default disabled:opacity-50 rounded-ui-s"
    >
      <span className="min-w-0">
        <span className="block font-display font-bold text-[15px] text-ink">{label}</span>
        {help && <span className="block text-[13px] leading-snug text-muted mt-0.5">{help}</span>}
      </span>
      <span className="switch-track" aria-hidden="true" />
    </button>
  );
}
