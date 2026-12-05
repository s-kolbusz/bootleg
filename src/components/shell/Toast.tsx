import { AnimatePresence, motion } from "motion/react";

export function Toast({ message }: { message: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 z-50 flex justify-center"
      style={{ bottom: "calc(env(safe-area-inset-bottom) + 88px)" }}
    >
      <AnimatePresence>
        {message && (
          <motion.div
            key={message}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            className="px-4 py-2.5 rounded-full bg-ink text-bg text-[14px] font-semibold shadow-[0_10px_30px_rgba(0,0,0,0.5)]"
          >
            {message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
