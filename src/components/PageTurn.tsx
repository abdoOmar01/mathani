"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect } from "react";
import { withBase } from "@/lib/base-path";

type Dir = "next" | "prev";
/** A page turn, or "swap": the same place opening in another riwaya's mushaf (RiwayaRedirect). */
type Kind = Dir | "swap";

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
 * globals.css). The new page is "in place" when its <PageTurn> mounts (or gets new prev/next),
 * after <MushafFit> (rendered before it) has fitted its lines, so the animation never shows an
 * unfitted page. If it is not in place after `wait` ms (not prefetched, slow to load), the old page
 * is let go and the new one shows when it arrives.
 *
 * The old page's picture is drawn where the new page is; the new page usually opens scrolled to
 * its top, so --turn-dy moves the old picture back to where the reader saw it.
 */
function runTransition(kind: Kind, navigate: () => void, wait: number) {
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
  root.dataset.turn = kind;
  const transition = document.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(() => finishTurn?.(), wait);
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

/** A page turn: if the new page is not in place in 1.5 s, it swaps when it arrives. */
const animateTurn = (dir: Dir, navigate: () => void) => runTransition(dir, navigate, 1500);

/**
 * Opens the same place in another riwaya's mushaf (or back in Hafs's): the old page stays on screen,
 * untouched, until the new one is in place and fitted, then crossfades into it. The caller has
 * loaded the new page's data and font first (RiwayaRedirect), so that is quick.
 */
export function animateSwap(navigate: () => void) {
  runTransition("swap", navigate, 3000); // the browser gives up on a transition after 4 s
}

/** Runs `fn` when the browser is idle (soon after, where it cannot tell). */
function whenIdle(fn: () => void) {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(fn, { timeout: 2000 });
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(fn, 300);
  return () => clearTimeout(id);
}

/** How far a finger must move sideways, quickly and mostly sideways, for a swipe to turn the page. */
const SWIPE_PX = 50;
const SWIPE_MS = 800;

/**
 * Turns pages like a printed Arabic mushaf, whose next page lies to the left:
 * - keys: ← next, → previous;
 * - touch: swipe right (drag the page towards the right) for the next page, left for the previous;
 *   the page turns as soon as the finger has moved far enough, without waiting for it to lift;
 * - the pager's links (rel="next" / rel="prev").
 * The neighbouring pages are prefetched, and the page after next (`ahead`) when the browser is idle,
 * so the new page shows at once, and one turn runs at a time (a held-down key or a double swipe does
 * not skip pages). Used by the mushaf pages and the ayah pages.
 *
 * `shallow`: the pages are one route read from the URL's search part (the riwaya reader), so a turn
 * only changes the URL (history.pushState, which Next.js's router follows) and the page renders from
 * data it has loaded already: no request to the server for the route.
 */
export function PageTurn({ prev, next, ahead, shallow }: { prev?: string; next?: string; ahead?: string; shallow?: boolean }) {
  const router = useRouter();

  // This page is in place: let a turn that is waiting for it animate.
  useLayoutEffect(() => {
    finishTurn?.();
  }, [prev, next]);

  useEffect(() => {
    if (shallow) return;
    if (next) router.prefetch(next);
    if (prev) router.prefetch(prev);
    if (ahead) return whenIdle(() => router.prefetch(ahead));
  }, [router, prev, next, ahead, shallow]);

  useEffect(() => {
    // Reset when the next page renders (new prev/next).
    let turning = false;
    const turn = (dir: Dir) => {
      const href = dir === "next" ? next : prev;
      if (!href || turning) return;
      turning = true;
      animateTurn(dir, () => (shallow ? history.pushState(null, "", withBase(href)) : router.push(href)));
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
      // in an open popover (the sidebar, the settings) or on the recitation's bar.
      const inPopover = (e.target as Element).closest?.("[popover]") || [...document.querySelectorAll(":popover-open")].some(shown) || (e.target as Element).closest?.(".audio-bar");
      start =
        e.touches.length === 1 && !inPopover && !getSelection()?.toString()
          ? { x: t.clientX, y: t.clientY, t: e.timeStamp }
          : null;
    };
    // The page turns while the finger is still moving, once the swipe is clearly one: far enough,
    // mostly sideways, and quick (not a slow drag). The rest of the gesture then does nothing.
    const onTouchMove = (e: TouchEvent) => {
      if (!start) return;
      if (e.touches.length !== 1 || e.timeStamp - start.t > SWIPE_MS || (window.visualViewport?.scale ?? 1) > 1.01) {
        start = null; // a second finger, a slow drag, or zoomed in: the reader is panning
        return;
      }
      const t = e.touches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.abs(dy) > 30 && Math.abs(dy) > Math.abs(dx)) {
        start = null; // scrolling
        return;
      }
      if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < 2 * Math.abs(dy)) return;
      start = null;
      turn(dx > 0 ? "next" : "prev");
    };
    const onTouchEnd = () => {
      start = null;
    };

    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onClick, true);
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [router, prev, next, shallow]);
  return null;
}

