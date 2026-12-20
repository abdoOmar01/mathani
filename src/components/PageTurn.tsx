"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect } from "react";

type Dir = "next" | "prev";

// The page turn being animated: resolves its view transition's update once the new page is in.
let finishTurn: (() => void) | null = null;
let turnId = 0;

/** Whether an open popover can be seen: one in bars ReaderChrome has hidden cannot. */
const shown = (el: Element) => !el.checkVisibility || el.checkVisibility({ visibilityProperty: true });

const pageTop = () =>
  [...document.querySelectorAll(".turn-page")].find((el) => el.getClientRects().length)?.getBoundingClientRect().top ?? 0;

/**
 * Runs a page turn as a view transition: the browser keeps showing the old page while the new one
 * is put in place, then animates from one to the other (.turn-page and html[data-turn] in
 * globals.css). The new page is "in place" when its <PageTurn> mounts, after <MushafFit> (rendered
 * before it) has fitted its lines, so the animation never shows an unfitted page.
 *
 * The old page's picture is drawn where the new page is; the new page usually opens scrolled to
 * its top, so --turn-dy moves the old picture back to where the reader saw it.
 */
function animateTurn(dir: Dir, navigate: () => void) {
  const root = document.documentElement;
  if (
    !document.startViewTransition ||
    matchMedia("(prefers-reduced-motion: reduce)").matches ||
    document.visibilityState !== "visible"
  ) {
    navigate();
    return;
  }
  const id = ++turnId;
  const oldTop = pageTop();
  root.dataset.turn = dir;
  const transition = document.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        // Not prefetched and slow to load: stop holding the old page, it swaps when it arrives.
        const timer = setTimeout(() => finishTurn?.(), 1500);
        finishTurn = () => {
          clearTimeout(timer);
          finishTurn = null;
          // After the rest of the commit, which scrolls the new page into view.
          queueMicrotask(() => {
            root.style.setProperty("--turn-dy", `${Math.round(oldTop - pageTop())}px`);
            resolve();
          });
        };
        navigate();
      }),
  );
  transition.ready.catch(() => {}); // skipped (e.g. another turn started): nothing to animate
  transition.finished.finally(() => {
    if (turnId !== id) return;
    delete root.dataset.turn;
    root.style.removeProperty("--turn-dy");
  });
}

/**
 * Turns pages like a printed Arabic mushaf, whose next page lies to the left:
 * - keys: ← next, → previous;
 * - touch: swipe right (drag the page towards the right) for the next page, left for the previous;
 * - the pager's links (rel="next" / rel="prev").
 * The neighbouring pages are prefetched, so the new page shows at once, and one turn runs at a
 * time (a held-down key or a double swipe does not skip pages). Used by the mushaf pages and the
 * ayah pages.
 */
export function PageTurn({ prev, next }: { prev?: string; next?: string }) {
  const router = useRouter();

  // This page is in place: let a turn that is waiting for it animate.
  useLayoutEffect(() => {
    finishTurn?.();
  }, [prev, next]);

  useEffect(() => {
    if (next) router.prefetch(next);
    if (prev) router.prefetch(prev);
  }, [router, prev, next]);

  useEffect(() => {
    // Reset when the next page renders (new prev/next).
    let turning = false;
    const turn = (dir: Dir) => {
      const href = dir === "next" ? next : prev;
      if (!href || turning) return;
      turning = true;
      animateTurn(dir, () => router.push(href));
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const el = e.target as HTMLElement;
      // Typing, or moving around an open popover (the sidebar, the settings).
      if (el.closest("input, textarea, select, [contenteditable], [popover]")) return;
      if (e.key === "ArrowLeft") turn("next");
      if (e.key === "ArrowRight") turn("prev");
    };

    // Before <Link> handles it (capture phase): a plain click on a pager link is a page turn.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const link = (e.target as Element).closest?.<HTMLAnchorElement>('a[rel="next"], a[rel="prev"]');
      if (!link) return;
      e.preventDefault();
      turn(link.rel === "next" ? "next" : "prev");
    };

    let start: { x: number; y: number; t: number } | null = null;
    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      // One finger only (pinch-zoom is not a page turn), not while text is being selected, and not
      // in an open popover (the sidebar, the settings).
      const inPopover = (e.target as Element).closest?.("[popover]") || [...document.querySelectorAll(":popover-open")].some(shown);
      start =
        e.touches.length === 1 && !inPopover && !getSelection()?.toString()
          ? { x: t.clientX, y: t.clientY, t: e.timeStamp }
          : null;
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
      turn(dx > 0 ? "next" : "prev");
    };

    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onClick, true);
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [router, prev, next]);
  return null;
}
