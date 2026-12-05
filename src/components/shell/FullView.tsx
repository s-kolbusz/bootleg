import { useEffect, useRef, type ReactNode } from "react";
import { X } from "@phosphor-icons/react";

interface FullViewProps {
  id: string;
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  /** Small line above the title (e.g. the year). */
  eyebrow?: ReactNode;
  closeLabel: string;
  children: ReactNode;
}

/**
 * A full-screen view on every screen size, built on the native modal <dialog>
 * (focus trap, Escape and an inert background come from the browser).
 */
export function FullView({ id, open, onClose, title, eyebrow, closeLabel, children }: FullViewProps) {
  const ref = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} id={id} className="fullview" aria-labelledby={`${id}-title`} onClose={onClose}>
      <div className="h-full overflow-y-auto studio-scroll" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <header
          className="sticky top-0 z-20 bg-bg/90 backdrop-blur-md border-b border-line"
          style={{ paddingTop: "env(safe-area-inset-top)" }}
        >
          <div className="max-w-[1120px] mx-auto h-16 px-4 sm:px-8 flex items-center justify-between gap-3">
            <div className="min-w-0">
              {eyebrow && <p className="text-[12px] font-semibold text-muted leading-none mb-1">{eyebrow}</p>}
              <h2 id={`${id}-title`} className="font-display font-bold text-[19px] sm:text-[21px] leading-tight tracking-[-0.01em] truncate">
                {title}
              </h2>
            </div>
            <button type="button" className="btn btn-quiet btn-icon shrink-0" onClick={() => ref.current?.close()} aria-label={closeLabel}>
              <X size={20} aria-hidden="true" />
            </button>
          </div>
        </header>
        <div className="max-w-[1120px] mx-auto px-4 sm:px-8 pt-6 sm:pt-10 pb-16">{children}</div>
      </div>
    </dialog>
  );
}
