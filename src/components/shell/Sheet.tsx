import { useEffect, useRef, type ReactNode } from "react";
import { X } from "@phosphor-icons/react";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  closeLabel: string;
  /** Desktop width in px (mobile is always full width, from the bottom). */
  width?: number;
  /** Prevent closing (e.g. while exporting). */
  locked?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  id: string;
}

/**
 * Bottom sheet on phones, centred panel on desktop. Built on the native modal
 * <dialog>: focus trap, Escape and inert background are handled by the browser.
 */
export function Sheet({ open, onClose, title, closeLabel, width = 520, locked, children, footer, id }: SheetProps) {
  const ref = useRef<HTMLDialogElement | null>(null);
  const lockedRef = useRef(locked);
  lockedRef.current = locked;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);

  // Light dismiss for browsers without `closedby`.
  useEffect(() => {
    const d = ref.current;
    if (!d || "closedBy" in HTMLDialogElement.prototype) return;
    let downOutside = false;
    const outside = (e: PointerEvent) => {
      const r = d.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const down = (e: PointerEvent) => (downOutside = outside(e));
    const up = (e: PointerEvent) => {
      if (!lockedRef.current && downOutside && outside(e)) d.close();
    };
    d.addEventListener("pointerdown", down);
    d.addEventListener("pointerup", up);
    return () => {
      d.removeEventListener("pointerdown", down);
      d.removeEventListener("pointerup", up);
    };
  }, []);

  return (
    <dialog
      ref={ref}
      id={id}
      className="sheet"
      style={{ ["--sheet-w" as string]: `${width}px` }}
      aria-labelledby={`${id}-title`}
      closedby={locked ? "none" : "any"}
      onCancel={(e) => {
        if (lockedRef.current) e.preventDefault();
      }}
      onClose={onClose}
    >
      <div className="flex flex-col max-h-[88dvh]" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div aria-hidden="true" className="sm:hidden mx-auto mt-2 h-1 w-9 rounded-full bg-white/20 shrink-0" />
        <header className="shrink-0 flex items-center justify-between gap-3 pl-5 pr-2.5 pt-2 sm:pt-3 pb-1">
          <h2 id={`${id}-title`} className="font-display text-[19px] font-bold tracking-[-0.01em]">
            {title}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => ref.current?.close()}
            disabled={locked}
            aria-label={closeLabel}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto studio-scroll px-5 pb-5">{children}</div>
        {footer && <div className="shrink-0 px-5 pb-5 pt-3 border-t border-line">{footer}</div>}
      </div>
    </dialog>
  );
}
