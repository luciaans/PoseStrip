"use client";

import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import * as m from "motion/react-m";
import type { ReactNode } from "react";

// "user" drops movement for people who ask for reduced motion.
export function MotionProvider({ children }: { children: ReactNode }) {
  return <LazyMotion features={domAnimation} strict><MotionConfig reducedMotion="user">{children}</MotionConfig></LazyMotion>;
}

// Fades up once, when scrolled into view.
export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return <m.div className={className} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .2 }}
    transition={{ duration: .45, ease: [.22, 1, .36, 1], delay }}>{children}</m.div>;
}

// A short spring when the element first appears, or when its key changes.
export function Pop({ children, className, from = .6 }: { children: ReactNode; className?: string; from?: number }) {
  return <m.span className={className} initial={{ opacity: 0, scale: from }} animate={{ opacity: 1, scale: 1 }}
    transition={{ type: "spring", stiffness: 420, damping: 26 }}>{children}</m.span>;
}

// A hero strip: drops in with a tilt, then floats slowly and lifts on hover.
export function HeroStrip({ children, className, index }: { children: ReactNode; className?: string; index: number }) {
  const tilt = (index - 1) * 5;
  return <m.div className={className} initial={{ opacity: 0, y: -48, rotate: tilt * 2 }} animate={{ opacity: 1, y: 0, rotate: 0 }}
    whileHover={{ y: -14, rotate: tilt, scale: 1.04, transition: { type: "spring", stiffness: 320, damping: 20 } }}
    transition={{ type: "spring", stiffness: 120, damping: 14, delay: .2 + index * .14 }}>
    <m.div animate={{ y: [0, -9, 0] }} transition={{ duration: 5 + index, repeat: Infinity, ease: "easeInOut", delay: 1 + index * .3 }}>{children}</m.div>
  </m.div>;
}
