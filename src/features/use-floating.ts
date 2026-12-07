"use client";

import { useRef, useState, type CSSProperties, type PointerEvent } from "react";

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)));

// A panel anchored bottom right that can be dragged around and widened from its top left corner.
// Phones use a bottom sheet instead, so nothing here applies up to 690px.
export function useFloating() {
  const [box, setBox] = useState({ right: 24, bottom: 24, width: 340 });
  const start = useRef<{ x: number; y: number; height: number; resize: boolean } & typeof box | null>(null);

  // One set of handlers; the corner grip is marked with data-resize.
  const handlers = {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      const target = event.currentTarget;
      const button = (event.target as Element).closest("button");
      if (window.innerWidth <= 690 || (button && button !== target)) return;
      const panel = target.closest<HTMLElement>('[data-slot="dialog-content"]');
      if (!panel) return;
      event.preventDefault();
      target.setPointerCapture(event.pointerId);
      start.current = { ...box, x: event.clientX, y: event.clientY, height: panel.offsetHeight, resize: "resize" in target.dataset };
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const from = start.current;
      if (!from) return;
      const dx = event.clientX - from.x;
      const dy = event.clientY - from.y;
      setBox(from.resize
        ? { right: from.right, bottom: from.bottom, width: clamp(from.width - dx, 300, Math.min(720, window.innerWidth - from.right - 8)) }
        : { width: from.width, right: clamp(from.right - dx, 0, window.innerWidth - from.width), bottom: clamp(from.bottom - dy, 0, window.innerHeight - from.height) });
    },
    onPointerUp() { start.current = null; },
    onPointerCancel() { start.current = null; },
  };

  return {
    style: { "--right": `${box.right}px`, "--bottom": `${box.bottom}px`, "--width": `${box.width}px` } as CSSProperties,
    handlers,
  };
}
