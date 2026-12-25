"use client";

import { useMemo, useSyncExternalStore } from "react";
import { readPref, subscribePrefs } from "@/lib/prefs";
import { BOOKMARKS_KEY, parseBookmarks, savedAnchor } from "@/lib/saved";

/**
 * The ayahs the reader has saved, marked in the mushaf they were saved in by a ribbon behind their
 * number: by their anchors, as the one being recited is (AudioPlayer), so the marks are right on every
 * page as it turns and in both views. The ribbon is drawn by CSS (globals.css, --saved-ribbon) and takes
 * no room: the lines of the mushaf keep their size. The number takes some of the text's colour, to be read on it.
 */
export function SavedMarks() {
  const raw = useSyncExternalStore(subscribePrefs, () => readPref(BOOKMARKS_KEY), () => null);
  const css = useMemo(() => {
    const at = parseBookmarks(raw).flatMap((b) => {
      const place = savedAnchor(b.key);
      return place ? [`[data-reader="${place.riwaya}"] [data-anchor="${place.anchor}"]`] : [];
    });
    if (!at.length) return null;
    return `:is(${at.join()}) .ayah-end{--saved-ribbon:"";color:color-mix(in srgb,var(--gold) 60%,var(--foreground))}`;
  }, [raw]);
  return css && <style>{css}</style>;
}
