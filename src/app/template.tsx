"use client";

import * as m from "motion/react-m";
import type { ReactNode } from "react";

// Remounts on every navigation, so each page fades up.
export default function Template({ children }: { children: ReactNode }) {
  return <m.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .35, ease: [.22, 1, .36, 1] }}>{children}</m.div>;
}
