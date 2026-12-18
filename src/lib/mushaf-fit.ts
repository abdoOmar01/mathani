// Fit factors of mushaf lines (see <MushafFit>), remembered per Quran font and page so a page
// is drawn fitted from its first frame, even before its font has loaded.
//
// A factor is the font-size multiplier (--fit) that sizes a line to the page width. It does not
// depend on the width (everything on the page scales with it), only on the font and the text, so
// one entry per font and page holds at every screen size. Stored in localStorage as
// { [page]: { [index of the line among .mushaf-page's children]: factor } }, factors other than 1 only.

const KEY_PREFIX = "mushaf-fit:v3:";

export type PageFits = Record<number, number>;

/** The Quran font the page is drawn in (html[data-qfont], see prefs.ts). */
export const currentFont = () => document.documentElement.dataset.qfont ?? "hafs";

function readAll(font: string): Record<string, PageFits> {
  try {
    return JSON.parse(localStorage.getItem(KEY_PREFIX + font) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

export function readFits(font: string, page: number): PageFits | undefined {
  return readAll(font)[page];
}

export function saveFits(font: string, page: number, fits: PageFits) {
  const all = readAll(font);
  if (JSON.stringify(all[page] ?? {}) === JSON.stringify(fits)) return;
  all[page] = fits;
  try {
    localStorage.setItem(KEY_PREFIX + font, JSON.stringify(all));
    localStorage.removeItem(`mushaf-fit:v2:${font}`); // factors for the earlier page size
  } catch {
    // storage unavailable: pages are fitted after they are drawn, as before
  }
}

export const BOOT_STYLE_ID = "mushaf-fit-boot";

/**
 * Runs in <head> before first paint (after settingsBootScript, see layout.tsx). On a mushaf page
 * (/page/N) loaded from the server, it adds the remembered factors as a stylesheet, so the page is
 * drawn fitted from its first frame. <MushafFit> takes over after hydration and removes it.
 * Client-side page turns don't need it: <MushafFit> fits them before they are painted.
 */
export const fitBootScript = `try{var m=/\\/page\\/(\\d+)\\/?$/.exec(location.pathname),` +
  `f=m&&JSON.parse(localStorage.getItem(${JSON.stringify(KEY_PREFIX)}+(document.documentElement.dataset.qfont||"hafs"))||"{}")[m[1]];` +
  `if(f){var c="";for(var i in f)c+='.mushaf-page[data-page="'+m[1]+'"]>:nth-child('+(+i+1)+'){--fit:'+(+f[i])+"}";` +
  `var e=document.createElement("style");e.id=${JSON.stringify(BOOT_STYLE_ID)};e.textContent=c;document.head.appendChild(e)}}catch(e){}`;
