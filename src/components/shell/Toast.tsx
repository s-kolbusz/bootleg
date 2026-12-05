import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { T } from "../../lib/motion";

type PopoverEl = HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void };

/**
 * One status message at a time. The container is a manual popover that is
 * re-shown for every message, which puts it above whatever dialog is open.
 */
export function Toast({ message }: { message: string }) {
  const ref = useRef<PopoverEl | null>(null);
  const supported = typeof HTMLElement !== "undefined" && "showPopover" in HTMLElement.prototype;

  useEffect(() => {
    const el = ref.current;
    if (!el || !message || !el.showPopover) return;
    try {
      if (el.matches(":popover-open")) el.hidePopover?.();
      el.showPopover();
    } catch {
      /* the fallback class keeps it visible */
    }
  }, [message]);

  return (
    <div
      ref={ref}
      popover={supported ? "manual" : undefined}
      role="status"
      aria-live="polite"
      className={`toast-layer ${supported ? "" : "toast-fallback z-50"}`}
    >
      <AnimatePresence>
        {message && (
          <motion.div
            key={message}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0, transition: T.state }}
            exit={{ opacity: 0, transition: T.exit }}
            className="max-w-[440px] px-4 py-2.5 rounded-ui-m bg-ink text-bg text-[14px] leading-snug font-semibold text-center text-balance shadow-[0_10px_30px_rgba(0,0,0,0.5)]"
          >
            {message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
