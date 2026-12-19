"use client";

import { useLayoutEffect } from "react";
import { BOOT_STYLE_ID, currentFont, readFits, saveFits, type PageFits } from "@/lib/mushaf-fit";
import { subscribePrefs } from "@/lib/prefs";

/** True once the font the mushaf lines are drawn in has loaded, so measuring them is meaningful. */
function fontReady(line: HTMLElement) {
  const family = getComputedStyle(line).fontFamily.split(",")[0];
  try {
    return document.fonts.check(`16px ${family}`, "بسم");
  } catch {
    return true;
  }
}

/** How much larger than the page's size a full line may be drawn to fill its width. */
const MAX_GROW = 1.1;
/** A surah's last line narrower than this share of the width is centred (riwaya pages). */
const SHORT = 0.8;

/**
 * Sizes each mushaf line to the page width, line by line. The page's font size makes a typical
 * line about fill the width (see .mushaf-frame in globals.css), but the screen font is not the
 * mushaf's calligraphy, so line widths vary: a line that comes out wider gets a smaller font
 * (--fit), and a full line that comes out narrower a larger one, up to MAX_GROW, so justifying it
 * does not leave wide gaps between its words. Widths scale with the page, so the factor holds at
 * every screen size.
 *
 * The page must never be seen unfitted, so this runs in a layout effect: on a page turn the lines
 * are measured and fitted before the browser paints the new page (and before a page-turn view
 * transition takes its picture of it). The factors are remembered (lib/mushaf-fit.ts) and applied
 * straight away while the font is still loading, and on a fresh load by a boot script. They are
 * measured again when a font loads, the reader picks another font, or switches from the ayahs
 * view to the page.
 *
 * In another riwaya's mushaf (RiwayaReader) the font is the riwaya's own (`font`, remembered apart
 * from Hafs's), and a surah's last line, which its data does not mark, is centred when it is short
 * (data-last-of-surah, under SHORT of the width), as printed.
 */

export function MushafFit({ page, font: fixedFont }: { page: number; font?: string }) {
  useLayoutEffect(() => {
    const fontOf = () => fixedFont ?? currentFont();
    let measured = ""; // the font the lines were last measured in
    let gone = false;
    const fit = () => {
      if (gone) return;
      const box = document.querySelector<HTMLElement>(`.mushaf-page[data-page="${page}"]`);
      // Hidden (the ayahs view is showing): measured when the reader switches back.
      if (!box?.getClientRects().length) return;
      const children = [...box.children] as HTMLElement[];
      const lines = children.filter((c) => c.classList.contains("mushaf-line"));
      if (!lines.length) return;
      const font = fontOf();
      if (!fontReady(lines[0])) {
        // Measuring the fallback font would be wrong: use the remembered factors until it loads.
        apply(children, readFits(font, page) ?? {});
        document.getElementById(BOOT_STYLE_ID)?.remove(); // replaced by the line styles
        return;
      }
      // All in one synchronous block, so no state in between is ever painted.
      document.getElementById(BOOT_STYLE_ID)?.remove();
      for (const l of lines) l.style.removeProperty("--fit");
      box.classList.add("mushaf-measuring"); // lines take their natural width
      const natural = lines.map((l) => l.getBoundingClientRect().width);
      box.classList.remove("mushaf-measuring");
      const fits: PageFits = {};
      const opening = box.classList.contains("mushaf-opening");
      lines.forEach((l, i) => {
        if (l.dataset.lastOfSurah !== undefined) l.classList.toggle("mushaf-centered", natural[i] < l.clientWidth * SHORT);
        // Full lines grow to the width too (a little), so their words are not set far apart;
        // centred lines (and the opening pages, all centred) keep the page's size.
        const grow = opening || l.classList.contains("mushaf-centered") ? 1 : MAX_GROW;
        const f = Math.min(grow, Math.floor((l.clientWidth / natural[i]) * 1000) / 1000);
        if (f !== 1) fits[children.indexOf(l)] = f;
      });
      apply(children, fits);
      saveFits(font, page, fits);
      measured = font;
    };

    fit();
    // Again when a font loads, the reader picks another one, or comes back from the ayahs view
    // to a page that was hidden when it loaded.
    const refit = () => {
      if (measured !== fontOf()) fit();
    };
    const fonts = document.fonts;
    fonts.addEventListener("loadingdone", refit);
    if (fonts.status !== "loaded") fonts.ready.then(refit);
    const unsubscribe = subscribePrefs(refit);
    return () => {
      gone = true;
      fonts.removeEventListener("loadingdone", refit);
      unsubscribe();
    };
  }, [page, fixedFont]);
  return null;
}

function apply(children: HTMLElement[], fits: PageFits) {
  children.forEach((c, i) => {
    if (fits[i]) c.style.setProperty("--fit", String(fits[i]));
    else c.style.removeProperty("--fit");
  });
}
