"use client";

import { useEffect } from "react";

/**
 * Places in a reader page carry data-anchor="s2" (a surah's opening) or "s2a255" (an ayah) in both
 * views; only the ayahs view also has them as ids, so the browser scrolls there by itself.
 */

const visible = (el: HTMLElement) => el.getClientRects().length > 0;

/** The element for an anchor in the view that is showing. */
export function findAnchor(anchor: string) {
  return [...document.querySelectorAll<HTMLElement>(`[data-anchor="${CSS.escape(anchor)}"]`)].find(visible);
}

/** The anchor of the first ayah (or surah opening) at the top of the screen, if the reader has scrolled. */
export function topAnchor() {
  if (window.scrollY < 80) return undefined;
  const header = document.querySelector("body > header")?.getBoundingClientRect().bottom ?? 0;
  return [...document.querySelectorAll<HTMLElement>("[data-anchor]")]
    .find((el) => visible(el) && el.getBoundingClientRect().bottom > header + 8)
    ?.dataset.anchor;
}

/**
 * Scrolls to an anchor. In the ayahs view its row goes to the top; in the page view the page is
 * shown from its top line if the anchor fits on screen that way, as a printed page is read.
 */
export function scrollToAnchor(anchor: string | undefined) {
  const el = anchor ? findAnchor(anchor) : undefined;
  if (!el) return false;
  if (el.closest(".view-page")) {
    window.scrollTo({ top: 0 });
    el.scrollIntoView({ block: "nearest" });
  } else {
    el.scrollIntoView({ block: "start" });
  }
  return true;
}

/**
 * Briefly highlights the place a link led to (every visible part of it: in the page view an ayah
 * is split over several lines). The fade is CSS ([data-flash] in globals.css).
 */
export function flashAnchor(anchor: string) {
  const parts = [...document.querySelectorAll<HTMLElement>(`[data-anchor="${CSS.escape(anchor)}"]`)].filter(visible);
  for (const el of parts) {
    delete el.dataset.flash;
    void el.offsetWidth; // restart the animation if it is already running
    el.dataset.flash = "";
    el.addEventListener("animationend", () => delete el.dataset.flash, { once: true });
  }
}

/**
 * Brings the reader to the place named in the URL (#s2a255) and highlights it. The ayahs view has
 * an element with that id, so the browser scrolls there by itself; the page view does not.
 */
export function ScrollToHash() {
  useEffect(() => {
    const anchor = decodeURIComponent(location.hash.slice(1));
    if (!anchor) return;
    const scrolled = !!document.getElementById(anchor)?.getClientRects().length; // the browser does it
    // After Next.js has applied its own scroll for this navigation.
    const frame = requestAnimationFrame(() => {
      if (scrolled || scrollToAnchor(anchor)) flashAnchor(anchor);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return null;
}
