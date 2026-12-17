"use client";

import { useEffect } from "react";
import { readPref, writePref } from "@/lib/prefs";

/** Set once the reader has hidden the bars themselves: until then a reader page opens with them shown. */
const TIP_KEY = "reader-bars-tip";

/**
 * Immersive reading on phones (styles in globals.css, under "Immersive reader"): in the page view
 * the mushaf page fills the screen and the bars (site header, page info, pagers) are hidden until
 * the reader taps the page; another tap, or Escape, hides them again.
 *
 * html.reader marks a reader page (the site header is in the root layout); html.chrome-shown
 * shows the bars, and stays across page turns so the pager buttons can be tapped in a row. Taps on
 * links (an ayah's number opens its tafsir) and pause marks keep their own meaning, and a swipe
 * (which turns the page, see PageKeys) fires no click. The very first reader page opens with the
 * bars shown, and a tip on how to hide them.
 */
export function ReaderChrome() {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("reader");
    if (!readPref(TIP_KEY)) root.classList.add("chrome-shown");

    const onClick = (e: MouseEvent) => {
      const el = e.target as Element;
      // Anywhere on the page or beside it (landscape), but not on the bars themselves.
      if (!el.closest?.("main") || el.closest(".reader-topbar, .mushaf-pager") || root.dataset.view === "ayahs") return;
      if (el.closest("a, button, input, .waqf")) return;
      if (getSelection()?.toString()) return; // selecting text, not tapping
      if (!root.classList.toggle("chrome-shown")) seen();
    };
    const seen = () => {
      if (!readPref(TIP_KEY)) writePref(TIP_KEY, "1");
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && root.classList.contains("chrome-shown")) {
        root.classList.remove("chrome-shown");
        seen();
      }
    };

    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
      root.classList.remove("reader", "chrome-shown");
    };
  }, []);
  return null;
}
