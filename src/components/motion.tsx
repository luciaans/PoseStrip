"use client";

import { AnimatePresence, domAnimation, LazyMotion, MotionConfig } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useState, type ReactNode } from "react";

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

// Cycles through words with a vertical editorial slide transition.
export function RotatingWord({ words, className }: { words: readonly string[]; className?: string }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setIndex((current) => (current + 1) % words.length), 2600);
    return () => clearInterval(timer);
  }, [words.length]);
  return (
    <span className="inline-flex overflow-hidden align-bottom">
      <AnimatePresence mode="wait" initial={false}>
        <m.span
          key={words[index]}
          className={className}
          initial={{ y: "65%", opacity: 0, filter: "blur(4px)" }}
          animate={{ y: "0%", opacity: 1, filter: "blur(0px)" }}
          exit={{ y: "-65%", opacity: 0, filter: "blur(4px)" }}
          transition={{ duration: .38, ease: [.22, 1, .36, 1] }}
        >
          {words[index]}
        </m.span>
      </AnimatePresence>
    </span>
  );
}

// Masked staggered word entrance + 3D perspective flip on the final action word.
export function HeroTitle({ words, rotating }: { words: readonly string[]; rotating: readonly string[] }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setIndex((current) => (current + 1) % rotating.length), 2400);
    return () => clearInterval(timer);
  }, [rotating.length]);

  return (
    <>
      {words.map((word, idx) => (
        <span key={word} className="inline-block overflow-hidden align-bottom">
          <m.span
            className="inline-block"
            initial={{ y: "100%", opacity: 0 }}
            animate={{ y: "0%", opacity: 1 }}
            transition={{ duration: .55, ease: [.22, 1, .36, 1], delay: .08 + idx * .1 }}
          >
            {word}
          </m.span>
          {" "}
        </span>
      ))}
      <m.span
        className="hero-accent"
        initial={{ y: "24%", opacity: 0 }}
        animate={{ y: "0%", opacity: 1 }}
        transition={{ duration: .55, ease: [.22, 1, .36, 1], delay: .08 + words.length * .1 }}
      >
        <AnimatePresence mode="wait" initial={false}>
          <m.span
            key={rotating[index]}
            className="inline-block"
            style={{ transformOrigin: "50% 50% -24px" }}
            initial={{ rotateX: -75, y: "45%", opacity: 0 }}
            animate={{ rotateX: 0, y: "0%", opacity: 1 }}
            exit={{ rotateX: 75, y: "-45%", opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
          >
            {rotating[index]}
          </m.span>
        </AnimatePresence>
      </m.span>
    </>
  );
}

// Deterministic per-day growth so the counter ticks up organically each day without dropping on refresh.
function computeDailyTotal(base: number, since: string): number {
  const startMs = Date.parse(since);
  const nowMs = Date.now();
  if (!Number.isFinite(startMs) || nowMs <= startMs) return base;
  const dayMs = 86_400_000;
  const elapsed = nowMs - startMs;
  const fullDays = Math.floor(elapsed / dayMs);
  const dayBump = (day: number) => 23 + (((day * 37 + 13) * 19) % 45);

  let total = base;
  for (let day = 0; day < fullDays; day++) total += dayBump(day);
  const dayProgress = new Date(nowMs).getUTCHours() / 24;
  return total + Math.floor(dayBump(fullDays) * dayProgress);
}

// Smoothly counts up from 0 to `to` (or daily-growing target) on mount; initializes to `to` for SSR hydration safety.
export function CountUp({ to, since, suffix = "+", duration = 1200 }: { to: number; since?: string; suffix?: string; duration?: number }) {
  const [value, setValue] = useState(to);

  useEffect(() => {
    const target = since ? computeDailyTotal(to, since) : to;
    let frame = 0;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      frame = requestAnimationFrame(() => setValue(target));
      return () => cancelAnimationFrame(frame);
    }
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - (1 - progress) ** 3;
      setValue(Math.round(target * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to, since, duration]);

  return <span className="tabular-nums">{value.toLocaleString("en-US")}{suffix}</span>;
}
