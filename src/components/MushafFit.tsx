"use client";

import { useEffect } from "react";
import { subscribePrefs } from "@/lib/prefs";

/**
 * Keeps each mushaf line on one line. The page's font size makes a typical line fill the width
 * (see .mushaf-frame in globals.css), but the screen font is not the mushaf's calligraphy, so some
 * lines come out wider: those get a smaller font (--fit). Widths scale with the page, so the
 * factor holds at every screen size; it is measured again when a font loads or the reader picks
 * another one, or switches from the ayahs view to the page.
 */
export function MushafFit({ page }: { page: number }) {
  useEffect(() => {
    let cancelled = false;
    const fit = () => {
      if (cancelled) return;
      const lines = [...document.querySelectorAll<HTMLElement>(".mushaf-page > .mushaf-line:not(.mushaf-surah-name)")];
      // Hidden (the ayahs view is showing): measured again when the reader switches back.
      if (!lines[0]?.getClientRects().length) return;
      const root = document.documentElement;
      for (const l of lines) l.style.removeProperty("--fit");
      root.classList.add("mushaf-measuring"); // lines take their natural width
      const natural = lines.map((l) => l.getBoundingClientRect().width);
      root.classList.remove("mushaf-measuring");
      lines.forEach((l, i) => {
        const room = l.clientWidth;
        if (natural[i] > room) l.style.setProperty("--fit", String(Math.floor((room / natural[i]) * 1000) / 1000));
      });
    };
    const refit = () => requestAnimationFrame(() => document.fonts.ready.then(fit));
    refit();
    document.fonts.addEventListener("loadingdone", refit);
    const unsubscribe = subscribePrefs(refit);
    return () => {
      cancelled = true;
      document.fonts.removeEventListener("loadingdone", refit);
      unsubscribe();
    };
  }, [page]);
  return null;
}
