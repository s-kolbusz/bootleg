import type { Ref } from "react";
import { X } from "@phosphor-icons/react";

/** Title row with a close button: the same in every sheet and side panel. */
export function PanelHeader({
  id,
  title,
  closeLabel,
  onClose,
  closeDisabled,
  titleRef,
}: {
  id: string;
  title: string;
  closeLabel: string;
  onClose: () => void;
  closeDisabled?: boolean;
  /** Set to move focus to the title when a non-modal panel opens. */
  titleRef?: Ref<HTMLHeadingElement>;
}) {
  return (
    <header className="shrink-0 flex items-center justify-between gap-3 pl-5 pr-3 pt-3 pb-2">
      <h2 id={id} ref={titleRef} tabIndex={titleRef ? -1 : undefined} className="min-w-0 font-display text-[19px] font-bold leading-tight tracking-[-0.01em] text-balance">
        {title}
      </h2>
      <button type="button" className="btn btn-quiet btn-icon" onClick={onClose} disabled={closeDisabled} aria-label={closeLabel}>
        <X size={20} aria-hidden="true" />
      </button>
    </header>
  );
}
