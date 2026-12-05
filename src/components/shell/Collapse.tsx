import type { ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { T } from "../../lib/motion";

/** Content behind a disclosure button: opens and closes by height. The wrapper keeps `id` for aria-controls. */
export function Collapse({ id, open, className, children }: { id: string; open: boolean; className?: string; children: ReactNode }) {
  return (
    <div id={id}>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1, transition: T.state }}
            exit={{ height: 0, opacity: 0, transition: T.exit }}
            className="overflow-hidden -mx-1 px-1"
          >
            <div className={className}>{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
