"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect } from "react";
import { BASE_PATH, withBase } from "@/lib/base-path";
import { keepPages } from "@/lib/offline";

type Dir = "next" | "prev";
/** A page turn, or "swap": the same place opening in another riwaya's mushaf (RiwayaRedirect). */
type Kind = Dir | "swap";

// The page turn being animated: resolves its view transition's update once the new page is in.
let finishTurn: (() => void) | null = null;
let turnId = 0;

/** What a turn from the page on screen opens, and how (set by its <PageTurn>). */
interface Turns {
  prev?: string;
  next?: string;
  go: (href: string) => void;
}
// Kept here, not in the component: the page is replaced under the finger as it turns, and a swipe
// begun just before that must go on to turn the page that came in.
let turns: Turns | null = null;
/** A turn is waiting for its page: others are ignored, for TURN_WAIT ms at most. */
let turning = false;
let lateTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * How long a turn holds the old page still while the new one comes (ms). Preloaded, it takes a small
 * part of this; if it is still downloading by then, the screen is let go, with the old page dimmed
 * (html[data-turn-wait]), and the reader can turn again, or back.
 */
const TURN_WAIT = 400;

/** The page a turn was waiting for is in, or the reader has gone elsewhere. */
function settle() {
  clearTimeout(lateTimer);
  turning = false;
  delete document.documentElement.dataset.turnWait;
}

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
 * is let go, without an animation, and the new one shows when it arrives.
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
        const timer = setTimeout(() => {
          transition.skipTransition(); // or the old page would slide out and in again
          done();
        }, wait);
        const done = () => {
          clearTimeout(timer);
          if (finishTurn === done) finishTurn = null;
          // After the rest of the commit, which scrolls the new page into view.
          queueMicrotask(() => {
            root.style.setProperty("--turn-dy", `${Math.round(oldTop - pageTop())}px`);
            resolve();
          });
        };
        finishTurn = done;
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

/** Whether the URL is this page's already: its turn has begun, and only its data is still to come. */
function isOpen(href: string) {
  const to = new URL(withBase(href), location.href);
  return to.pathname.replace(/\/$/, "") === location.pathname.replace(/\/$/, "") && to.search === location.search;
}

function turn(dir: Dir) {
  const from = turns;
  const href = from?.[dir];
  if (!from || !href || turning || isOpen(href)) return;
  settle();
  turning = true;
  lateTimer = setTimeout(() => {
    turning = false;
    document.documentElement.dataset.turnWait = "";
  }, TURN_WAIT);
  runTransition(dir, () => from.go(href), TURN_WAIT);
}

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

/**
 * Runs `fn` when the reader comes back to the app, or the connection does: a neighbouring page whose
 * preload failed (a weak signal, the phone asleep) is loaded then, rather than when it is turned to.
 */
export function onReturn(fn: () => void) {
  const onVisible = () => {
    if (document.visibilityState === "visible") fn();
  };
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("online", fn);
  return () => {
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("online", fn);
  };
}

/** How far a finger must move sideways, quickly and mostly sideways, for a swipe to turn the page. */
const SWIPE_PX = 50;
const SWIPE_MS = 800;

function onKey(e: KeyboardEvent) {
  // Taken already: moving along a row of tabs or choices.
  if (e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const el = e.target as HTMLElement;
  // Typing, or moving around an open popover (the sidebar, the settings).
  if (el.closest("input, textarea, select, [contenteditable], [popover]")) return;
  if (e.key === "ArrowLeft") turn("next");
  if (e.key === "ArrowRight") turn("prev");
}

// Before <Link> handles it (capture phase): a plain click on a pager link is a page turn.
function onClick(e: MouseEvent) {
  if (e.defaultPrevented || e.button !== 0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const link = (e.target as Element).closest?.<HTMLAnchorElement>('a[rel="next"], a[rel="prev"]');
  if (!link) return;
  e.preventDefault();
  turn(link.rel === "next" ? "next" : "prev");
}

const selected = () => getSelection()?.toString() ?? "";

/** The swipe being made: where and when it began, on what, and the text selected then. */
let swipe: { x: number; y: number; t: number; el: EventTarget; text: string } | null = null;

/** Drops the swipe being made: the finger is doing something else (a long press, SelectionBar). */
export function endSwipe() {
  swipe?.el.removeEventListener("touchmove", onTouchMove as EventListener);
  swipe?.el.removeEventListener("touchend", endSwipe);
  swipe?.el.removeEventListener("touchcancel", endSwipe);
  swipe = null;
}

function onTouchStart(e: TouchEvent) {
  endSwipe();
  const el = e.target as Element;
  // One finger only (pinch-zoom is not a page turn), and not in an open popover (the sidebar, the
  // settings), on the recitation's bar, or on the ayah page's row of sections, which swipes itself.
  if (e.touches.length !== 1 || el.closest?.("[popover], .audio-bar, .section-bar") || [...document.querySelectorAll(":popover-open")].some(shown)) return;
  const { clientX: x, clientY: y } = e.touches[0];
  swipe = { x, y, t: e.timeStamp, el, text: selected() };
  // On the element touched, not the window: a touch goes on being sent to it, and to it alone, once
  // the page it was on has been replaced.
  el.addEventListener("touchmove", onTouchMove as EventListener, { passive: true });
  el.addEventListener("touchend", endSwipe, { passive: true });
  el.addEventListener("touchcancel", endSwipe, { passive: true });
}

// The page turns while the finger is still moving, once the swipe is clearly one: far enough,
// mostly sideways, and quick (not a slow drag). The rest of the gesture then does nothing.
function onTouchMove(e: TouchEvent) {
  if (!swipe) return;
  // A second finger, a slow drag, or zoomed in: the reader is panning.
  if (e.touches.length !== 1 || e.timeStamp - swipe.t > SWIPE_MS || (window.visualViewport?.scale ?? 1) > 1.01) return endSwipe();
  const dx = e.touches[0].clientX - swipe.x;
  const dy = e.touches[0].clientY - swipe.y;
  if (Math.abs(dy) > 30 && Math.abs(dy) > Math.abs(dx)) return endSwipe(); // scrolling
  if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < 2 * Math.abs(dy)) return;
  // Text being selected by this very drag; a selection left from before does not hold the page.
  const selecting = selected() !== swipe.text;
  endSwipe();
  if (!selecting) turn(dx > 0 ? "next" : "prev");
}

/**
 * Turns pages like a printed Arabic mushaf, whose next page lies to the left:
 * - keys: ← next, → previous;
 * - touch: swipe right (drag the page towards the right) for the next page, left for the previous;
 *   the page turns as soon as the finger has moved far enough, without waiting for it to lift;
 * - the pager's links (rel="next" / rel="prev").
 * The neighbouring pages are prefetched, and the page after next (`ahead`) when the browser is idle,
 * so the new page shows at once, and one turn runs at a time (a held-down key or a double swipe does
 * not skip pages). They stay loaded for a day (staleTimes in next.config.ts), however long the reader
 * takes over a page. Used by the mushaf pages and the ayah pages.
 *
 * A turn takes the place of the page before in the browser's history: "back" leaves the mushaf for where it
 * was opened from, however many pages were turned.
 *
 * `shallow`: the pages are one route read from the URL's search part (the riwaya reader), so a turn
 * only changes the URL (history.replaceState, which Next.js's router follows) and the page renders from
 * data it has loaded already: no request to the server for the route.
 */
export function PageTurn({ prev, next, ahead, shallow }: { prev?: string; next?: string; ahead?: string; shallow?: boolean }) {
  const router = useRouter();

  // This page is in place: turns now start from it, and one that is waiting for it can animate. In
  // the commit that shows the page, so that no swipe falls between the old page and the new.
  useLayoutEffect(() => {
    const mine: Turns = { prev, next, go: (href) => (shallow ? history.replaceState(null, "", withBase(href)) : router.replace(href)) };
    turns = mine;
    settle();
    finishTurn?.();
    return () => {
      if (turns === mine) turns = null;
      settle();
    };
  }, [router, prev, next, shallow]);

  useEffect(() => {
    if (shallow) return;
    const preload = () => {
      if (next) router.prefetch(next);
      if (prev) router.prefetch(prev);
    };
    preload();
    const stop = onReturn(preload); // costs nothing for a page that is still loaded
    const cancel = ahead ? whenIdle(() => router.prefetch(ahead)) : undefined;
    return () => {
      stop();
      cancel?.();
    };
  }, [router, prev, next, ahead, shallow]);

  // Once the reader has stayed on the page a moment: not every page leafed through.
  useEffect(() => {
    const here = location.pathname.slice(BASE_PATH.length);
    const id = setTimeout(() => keepPages([here, next, prev, ahead].filter((h) => h !== undefined)).catch(() => {}), 700);
    return () => clearTimeout(id);
  }, [prev, next, ahead]);

  useLayoutEffect(() => {
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onClick, true);
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("popstate", settle); // back, while a page was still coming
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("popstate", settle);
    };
  }, []);
  return null;
}
