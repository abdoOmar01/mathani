// Placing small popovers (the ayah menu, a غريب word's meaning, a picker's list) by what was tapped.

const GAP = 6;
const MARGIN = 8;

/** Puts a fixed popover below `anchor`, or above it when there is no room, kept on screen. */
export function placePopover(el: HTMLElement, anchor: DOMRect) {
  const { width, height } = el.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const vh = document.documentElement.clientHeight;
  const below = anchor.bottom + GAP;
  el.style.left = `${Math.min(Math.max(anchor.left + anchor.width / 2 - width / 2, MARGIN), vw - width - MARGIN)}px`;
  el.style.top = `${below + height <= vh - MARGIN ? below : Math.max(anchor.top - GAP - height, MARGIN)}px`;
}

const LIST_MIN_WIDTH = 224;
const LIST_MAX_HEIGHT = 352;
/** A list with less room than this below its button opens above it, if there is more room there. */
const LIST_ROOM = 240;

/**
 * Puts a picker's list (<Picker>) by its button: as wide as it, from its start (right) edge, no higher
 * than the room there is. It is not measured, so this can run before it is shown.
 */
export function placeList(el: HTMLElement, anchor: DOMRect) {
  const vw = document.documentElement.clientWidth;
  const vh = document.documentElement.clientHeight;
  const width = Math.min(Math.max(anchor.width, LIST_MIN_WIDTH), vw - 2 * MARGIN);
  const below = vh - anchor.bottom - GAP - MARGIN;
  const above = anchor.top - GAP - MARGIN;
  const down = below >= LIST_ROOM || below >= above;
  el.style.width = `${width}px`;
  el.style.left = `${Math.min(Math.max(anchor.right - width, MARGIN), vw - width - MARGIN)}px`;
  el.style.top = down ? `${anchor.bottom + GAP}px` : "auto";
  el.style.bottom = down ? "auto" : `${vh - anchor.top + GAP}px`;
  el.style.maxHeight = `${Math.min(down ? below : above, LIST_MAX_HEIGHT)}px`;
}

// When a popup over the page (any of the above, or a pause mark's explanation) last closed: the tap
// outside that closes it is not also a tap on the page (ReaderChrome would show or hide the bars).
let closedAt = -Infinity;
export const markPopupClosed = () => {
  closedAt = performance.now();
};
export const popupJustClosed = () => performance.now() - closedAt < 500;

/**
 * A sheet over the dimmed page of a phone (.sheet) is closing: a tap on what is behind it only closes it.
 * Browsers close a popover as the finger lifts, and give the click that follows to the page.
 */
export function sheetClosed(sheet: HTMLElement) {
  markPopupClosed();
  if (!matchMedia("(max-width: 639px)").matches) return;
  const onClick = (e: MouseEvent) => {
    if (sheet.contains(e.target as Node)) return;
    e.preventDefault();
    e.stopPropagation();
  };
  window.addEventListener("click", onClick, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", onClick, true), 100);
}
