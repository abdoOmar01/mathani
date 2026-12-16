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

/** Brings the page view to the place named in the URL (#s2a255), which has no element with that id. */
export function ScrollToHash() {
  useEffect(() => {
    const anchor = decodeURIComponent(location.hash.slice(1));
    if (!anchor || document.getElementById(anchor)?.getClientRects().length) return; // the browser does it
    // After Next.js has applied its own scroll for this navigation.
    const frame = requestAnimationFrame(() => scrollToAnchor(anchor));
    return () => cancelAnimationFrame(frame);
  }, []);
  return null;
}
