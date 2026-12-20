"use client";

import { useEffect, useSyncExternalStore } from "react";
import { ayahMenuJustClosed } from "@/components/AyahMenu";
import { gharibPopupJustClosed } from "@/components/GharibPopup";
import { waqfTipJustClosed, wordPopupJustClosed } from "@/lib/popover";
import { SETTINGS_KEY, parseSettings, readPref, subscribePrefs, writePref } from "@/lib/prefs";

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
  useWakeLock();
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("reader");
    // Also when a menu of the site header is open: changing the riwaya in the settings opens another
    // reader, and a menu left open in hidden bars would be invisible yet hold off page turns (PageTurn).
    if (!readPref(TIP_KEY) || document.querySelector("body > header :popover-open")) root.classList.add("chrome-shown");

    const onClick = (e: MouseEvent) => {
      const el = e.target as Element;
      // Anywhere on the page or beside it (landscape), but not on the bars themselves.
      if (!el.closest?.("main") || el.closest(".reader-topbar, .mushaf-pager") || root.dataset.view === "ayahs") return;
      if (el.closest("a, button, input, .waqf, .ayah-menu, .rw-diff") || ayahMenuJustClosed() || gharibPopupJustClosed() || wordPopupJustClosed() || waqfTipJustClosed()) return;
      // A غريب word, while they are marked (Settings.gharib): the tap opens its meaning.
      if ("gharib" in root.dataset && el.closest("[data-gh]")) return;
      if (getSelection()?.toString()) return; // selecting text, not tapping
      if (!root.classList.toggle("chrome-shown")) seen();
    };
    const seen = () => {
      // Hidden bars keep no menu open (see above).
      for (const el of document.querySelectorAll<HTMLElement>("body > header :popover-open")) el.hidePopover();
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

/**
 * Keeps the screen on while a reader page is open, if the reader asked for it (a reading setting).
 * The browser drops the lock when the tab is hidden: it is taken again when the tab comes back.
 */
function useWakeLock() {
  const raw = useSyncExternalStore(subscribePrefs, () => readPref(SETTINGS_KEY), () => null);
  const awake = parseSettings(raw).awake;
  useEffect(() => {
    if (!awake || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const take = () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      navigator.wakeLock.request("screen").then(
        (l) => {
          if (gone) l.release();
          else lock = l;
        },
        () => {}, // refused (battery saver, no user gesture yet): the screen just dims as usual
      );
    };
    take();
    document.addEventListener("visibilitychange", take);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", take);
      lock?.release();
    };
  }, [awake]);
}
