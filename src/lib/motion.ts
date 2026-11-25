import type { Transition } from "motion/react";

export const spring = {
  snappy: { type: "spring", stiffness: 420, damping: 32 } as Transition,
  soft: { type: "spring", stiffness: 260, damping: 28 } as Transition,
  gentle: { type: "spring", stiffness: 140, damping: 22 } as Transition,
};

export const fadeUp = {
  hidden: { opacity: 0, y: 14 },
  show: (i = 0) => ({ opacity: 1, y: 0, transition: { ...spring.gentle, delay: 0.06 * i } }),
};
