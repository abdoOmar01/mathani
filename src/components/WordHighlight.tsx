"use client";

import { useEffect } from "react";
import { ayahParts, ayahWords } from "@/lib/ayah-dom";
import { followWords } from "@/lib/player";
import { placeAnchor } from "@/lib/reader-page";

const NAME = "recited-word"; // ::highlight(recited-word) in globals.css

/**
 * Marks the word being recited, wherever its ayah is on the page. The words have no elements of their own in
 * the page: the mark is a CSS highlight over the word's text, which leaves the letters joined as they are.
 * A browser without them (the CSS Custom Highlight API) keeps to the mark of the ayah.
 */
export function WordHighlight() {
  useEffect(() => {
    if (!("highlights" in CSS)) return;
    return followWords((at) => {
      // The words are found anew each time: the page may have turned, or changed its view or font.
      const range = at && ayahWords(ayahParts(placeAnchor(at.place)))[at.word];
      if (range) CSS.highlights.set(NAME, new Highlight(range));
      else CSS.highlights.delete(NAME);
    });
  }, []);
  return null;
}
