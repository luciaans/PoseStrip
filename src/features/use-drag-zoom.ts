"use client";

import { useEffect, useRef, type PointerEvent, type RefObject } from "react";
import { photoPlacement, type Photo } from "@/core/photo";
import type { EditChange } from "./use-booth";

const clampZoom = (zoom: number) => Math.max(1, Math.min(3, zoom));
const move = (value: number, delta: number, slack: number) => slack < 1 ? value : Math.max(-1, Math.min(1, value + delta / (slack / 2)));

// Drag to move, pinch or scroll to zoom, on a canvas that shows `photo`. Without a photo it does nothing.
export function useDragZoom(ref: RefObject<HTMLCanvasElement | null>, photo: Photo | undefined, update: (change: EditChange) => void) {
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const active = Boolean(photo);

  // React registers wheel listeners as passive, which cannot stop the page from scrolling.
  useEffect(() => {
    const target = ref.current;
    if (!target || !active) return;
    function wheel(event: WheelEvent) {
      event.preventDefault();
      update((edit) => ({ zoom: clampZoom(edit.zoom * Math.exp(-event.deltaY * .0015)) }));
    }
    target.addEventListener("wheel", wheel, { passive: false });
    return () => target.removeEventListener("wheel", wheel);
  }, [ref, active, update]);

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const previous = pointers.current.get(event.pointerId);
    if (!previous || !photo) return;
    const point = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, point);
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const before = Math.hypot(previous.x - other.x, previous.y - other.y);
      if (before) update((edit) => ({ zoom: clampZoom(edit.zoom * Math.hypot(point.x - other.x, point.y - other.y) / before) }));
      return;
    }
    const target = event.currentTarget;
    const box = target.getBoundingClientRect();
    // object-fit: contain can letterbox the canvas, so the larger ratio is the real scale.
    const scale = Math.max(target.width / box.width, target.height / box.height);
    const dx = (point.x - previous.x) * scale;
    const dy = (point.y - previous.y) * scale;
    const { width, height } = target;
    update((edit) => {
      const { w, h } = photoPlacement(photo.canvas.width, photo.canvas.height, width, height, edit);
      return { x: move(edit.x, edit.mirror ? -dx : dx, Math.abs(width - w)), y: move(edit.y, dy, Math.abs(height - h)) };
    });
  }

  const release = (event: PointerEvent<HTMLCanvasElement>) => { pointers.current.delete(event.pointerId); };

  return {
    onPointerDown: (event: PointerEvent<HTMLCanvasElement>) => {
      if (!photo) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    },
    onPointerMove,
    onPointerUp: release,
    onPointerCancel: release,
  };
}

// A modal dialog makes everything behind it inert, and the browser handles Escape.
export const openModal = (dialog: HTMLDialogElement | null) => { if (dialog && !dialog.open) dialog.showModal(); };
