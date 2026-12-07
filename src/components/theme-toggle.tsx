"use client";

import { Moon, Sun } from "lucide-react";
import * as m from "motion/react-m";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

const subscribe = (onChange: () => void) => {
  window.addEventListener("themechange", onChange);
  return () => window.removeEventListener("themechange", onChange);
};
const getSnapshot = () => document.documentElement.dataset.theme === "dark";
const getServerSnapshot = () => false;

export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  function toggle() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch { /* Storage may be restricted. */ }
    window.dispatchEvent(new Event("themechange"));
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
    >
      <m.span key={String(dark)} initial={{ rotate: -90, scale: .4 }} animate={{ rotate: 0, scale: 1 }}>
        {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
      </m.span>
    </Button>
  );
}
