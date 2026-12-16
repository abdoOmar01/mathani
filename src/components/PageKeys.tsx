"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Turns mushaf pages like a printed Arabic mushaf, whose next page lies to the left:
 * - keys: ← next, → previous;
 * - touch: swipe right (drag the page towards the right) for the next page, left for the previous.
 */
export function PageKeys({ prev, next }: { prev?: string; next?: string }) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowLeft" && next) router.push(next);
      if (e.key === "ArrowRight" && prev) router.push(prev);
    };

    let start: { x: number; y: number; t: number } | null = null;
    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      // One finger only (pinch-zoom is not a page turn), and not while text is being selected.
      start = e.touches.length === 1 && !getSelection()?.toString() ? { x: t.clientX, y: t.clientY, t: e.timeStamp } : null;
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (!start || e.changedTouches.length !== 1) return;
      if ((window.visualViewport?.scale ?? 1) > 1.01) return; // zoomed in: the reader is panning
      const t = e.changedTouches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      const quick = e.timeStamp - start.t < 800;
      start = null;
      // A clear horizontal swipe: long enough, mostly sideways, and quick (not a slow drag).
      if (!quick || Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
      const target = dx > 0 ? next : prev;
      if (target) router.push(target);
    };

    window.addEventListener("keydown", onKey);
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [router, prev, next]);
  return null;
}
