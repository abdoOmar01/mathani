"use client";

import { useMemo, useSyncExternalStore } from "react";
import { readPref, subscribePrefs } from "@/lib/prefs";
import { BOOKMARKS_KEY, parseBookmarks, savedAnchor } from "@/lib/saved";

/**
 * The ayahs the reader has saved, marked in the mushaf they were saved in: by their anchors, as the one
 * being recited is (AudioPlayer), so the marks are right on every page as it turns and in both views.
 * :where() keeps them under the marks of what is recited or selected.
 */
export function SavedMarks() {
  const raw = useSyncExternalStore(subscribePrefs, () => readPref(BOOKMARKS_KEY), () => null);
  const css = useMemo(() => {
    const at = parseBookmarks(raw).flatMap((b) => {
      const place = savedAnchor(b.key);
      return place ? [`[data-reader="${place.riwaya}"] [data-anchor="${place.anchor}"]`] : [];
    });
    if (!at.length) return null;
    const saved = `:where(${at.join()})`;
    return `${saved}{background-color:var(--saved);border-radius:.375rem}${saved} .ayah-end{background-color:var(--saved-sign);border-radius:999px}li${saved}{border-radius:0;box-shadow:inset -3px 0 var(--gold)}`;
  }, [raw]);
  return css && <style>{css}</style>;
}
