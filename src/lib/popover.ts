// Placing a small popover (the ayah menu, a غريب word's meaning) by what was tapped.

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

// When a riwaya word's popup (RiwayaReader) last closed: the tap that closed it is not also a tap on
// the page (ReaderChrome would show or hide the bars).
let wordPopupClosedAt = -Infinity;
export const markWordPopupClosed = () => {
  wordPopupClosedAt = performance.now();
};
export const wordPopupJustClosed = () => performance.now() - wordPopupClosedAt < 500;

// When a tapped pause mark's explanation (WaqfTooltip) last closed: the tap elsewhere that closes it
// is not also a tap on the page.
let waqfTipClosedAt = -Infinity;
export const markWaqfTipClosed = () => {
  waqfTipClosedAt = performance.now();
};
export const waqfTipJustClosed = () => performance.now() - waqfTipClosedAt < 500;
