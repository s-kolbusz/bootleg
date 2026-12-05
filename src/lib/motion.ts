/**
 * The shell's motion tokens for motion/react. They mirror the CSS custom
 * properties in src/index.css (`--dur-*`, `--ease-*`); motion.test.ts fails if
 * the two drift apart. Cards animate on their own and do not use these.
 *
 * press   120ms  hover and press feedback
 * state   200ms  a control or a small piece of content changing state
 *                (segmented control, switch, disclosure, toast, wizard step),
 *                and anything leaving the screen
 * panel   300ms  a sheet, side panel or full-screen view coming in
 * ambient 600ms  slow background changes that are not a response to an action
 */
import type { TargetAndTransition, Transition } from "motion/react";

type Bezier = [number, number, number, number];

export const DUR = { press: 0.12, state: 0.2, panel: 0.3, ambient: 0.6 } as const;

export const EASE: { out: Bezier; drawer: Bezier } = {
  /** Entering and state changes: fast start, soft landing, no overshoot. */
  out: [0.23, 1, 0.32, 1],
  /** Sheets, panels and full-screen views. */
  drawer: [0.32, 0.72, 0, 1],
};

export const T: { state: Transition; panel: Transition; exit: Transition } = {
  state: { duration: DUR.state, ease: EASE.out },
  panel: { duration: DUR.panel, ease: EASE.drawer },
  exit: { duration: DUR.state, ease: EASE.out },
};

interface Preset {
  initial: TargetAndTransition;
  animate: TargetAndTransition;
  exit: TargetAndTransition;
}

/** Small content appearing in place: a wizard step, a result, a status line. */
export const fadeUp: Preset = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: T.state },
  exit: { opacity: 0, transition: T.exit },
};

/** A panel sliding in from an edge ("x" from the right, "y" from the bottom). */
export const slideIn = (axis: "x" | "y", distance = 24): Preset => {
  const at = (v: number): TargetAndTransition => (axis === "x" ? { x: v } : { y: v });
  return {
    initial: { opacity: 0, ...at(distance) },
    animate: { opacity: 1, ...at(0), transition: T.panel },
    exit: { opacity: 0, ...at(distance), transition: T.exit },
  };
};
