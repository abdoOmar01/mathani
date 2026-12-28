// The Quran's text as it is on the page: an ayah's words as DOM ranges (to highlight the one being
// recited), and the clean text of what the reader selects (to copy). No word has an element of its own
// in the reader's static pages; they are found here in the text itself.
import { WAQF_CODES } from "./quran-text.ts";

const visible = (el: Element) => el.getClientRects().length > 0;

/**
 * The elements holding an ayah's text in the view that is showing: one per line of the mushaf page it
 * is on, or its row's text. `anchor` is «s2a255» (data-anchor).
 */
export function ayahParts(anchor: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(`[data-anchor="${CSS.escape(anchor)}"]`)]
    .filter(visible)
    .flatMap((el) => (el.matches("li") ? [...el.querySelectorAll<HTMLElement>(".quran, .riwaya-text")].slice(0, 1) : [el]));
}

/** A word where it is: from a place in one text node to a place in another (its letters may be coloured apart). */
interface Word {
  text: string;
  start: [Text, number];
  end: [Text, number];
}

/** What is not the ayah's words: its pause marks, ۞ and ۩ (written apart, as `tokenize` has them). */
const isMark = (t: string) => WAQF_CODES.has(t) || t === "۞" || t === "۩";

/** The words shown in an element, marks included; of a word in two forms, the one for the font. */
function tokensOf(el: Element): Word[] {
  const hidden = document.documentElement.dataset.qfont ? ".qf-hafs" : ".qf-std";
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, (n) =>
    n.parentElement!.closest(`${hidden}, .rw-note, .sr-only`) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  );
  const words: Word[] = [];
  let open: Word | null = null; // a word that reached the end of its text node, and may go on in the next
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    for (const m of node.data.matchAll(/\s+|\S+/g)) {
      const end = m.index + m[0].length;
      if (!m[0].trim()) open = null;
      else if (open) {
        open.text += m[0];
        open.end = [node, end];
      } else words.push((open = { text: m[0], start: [node, m.index], end: [node, end] }));
    }
  }
  return words;
}

const rangeOf = (first: Word, last = first) => {
  const r = document.createRange();
  r.setStart(...first.start);
  r.setEnd(...last.end);
  return r;
};

/** The words of an ayah, in order, as they are numbered everywhere (`tokenize`): marks are none. */
export const ayahWords = (parts: Element[]): Range[] =>
  parts.flatMap((el) => tokensOf(el).filter((w) => !isMark(w.text)).map((w) => rangeOf(w)));

/** The word a pause mark (.waqf) follows: its ayah, and its number there (as `ayahWords`); null outside one. */
export function markPlace(mark: Element): { surah: number; ayah: number; word: number } | null {
  const anchor = mark.closest<HTMLElement>("[data-anchor]")?.dataset.anchor;
  const at = /^s(\d+)a(\d+)$/.exec(anchor ?? "");
  if (!at) return null;
  const words = ayahWords(ayahParts(anchor!));
  const after = words.findIndex((w) => mark.compareDocumentPosition(w.startContainer) & Node.DOCUMENT_POSITION_FOLLOWING);
  return { surah: Number(at[1]), ayah: Number(at[2]), word: (after < 0 ? words.length : after) - 1 };
}

/** Where an element is in the strip that marks an entry: a word alone is "". */
export type StripPlace = "" | "first" | "mid" | "last" | "gap";

/**
 * The words of غريب entries and what is between them on the same line (.gh-gap: the space, a pause
 * mark), each with its place in the strip they make, to be marked as one. `word` selects the elements
 * that hold a word in `scope`, and `lit` are those to mark. Whatever else wraps the words does not
 * matter: they are taken in the order of the page.
 */
export function entryStrip(scope: ParentNode, word: string, lit: Set<HTMLElement>): Map<HTMLElement, StripPlace> {
  const strip = new Map<HTMLElement, StripPlace>();
  let before: HTMLElement | null = null; // the last word, if it is lit
  let gaps: HTMLElement[] = []; // since that word
  for (const el of scope.querySelectorAll<HTMLElement>(`${word}, .gh-gap`)) {
    if (el.matches(".gh-gap")) {
      gaps.push(el);
      continue;
    }
    const on = lit.has(el);
    if (on) strip.set(el, "");
    if (on && before && gaps.length) {
      strip.set(before, strip.get(before) === "last" ? "mid" : "first");
      for (const gap of gaps) strip.set(gap, "gap");
      strip.set(el, "last");
    }
    before = on ? el : null;
    gaps = [];
  }
  return strip;
}

// ---------- copying ----------

/**
 * The text of an element, or of the part of it in `range`: Tanzil's letters whatever the font (see
 * hafsWord), with the pause marks, and the number ﴿٢٥٥﴾ where an ayah ends (`numbers`; the sign itself
 * is drawn by CSS).
 */
export function cleanText(el: Element, { range, numbers = false }: { range?: Range; numbers?: boolean } = {}): string {
  const part = document.createRange();
  part.selectNodeContents(el);
  if (range) {
    if (range.compareBoundaryPoints(Range.START_TO_START, part) > 0) part.setStart(range.startContainer, range.startOffset);
    if (range.compareBoundaryPoints(Range.END_TO_END, part) < 0) part.setEnd(range.endContainer, range.endOffset);
  }
  const copy = part.cloneContents();
  copy.querySelectorAll(".qf-hafs, .rw-note, .sr-only").forEach((n) => n.remove());
  copy.querySelectorAll<HTMLElement>(".ayah-end").forEach((n) => n.replaceWith(numbers ? ` ﴿${n.dataset.n}﴾ ` : " "));
  return (copy.textContent ?? "").replace(/\s+/g, " ").trim();
}

/** Where the Quran's text is, and nothing else: the mushaf page's lines, a row's text, a quoted word. */
const TEXT = ".mushaf-line, .q-row, .q-hero, .quran, .riwaya-text";
const textAt = (node: Node) => (node instanceof Element ? node : node.parentElement)?.closest(TEXT) ?? null;

/** The selection, in whole words, when it begins and ends in the Quran's text; else null. */
export interface QuranSelection {
  range: Range;
  /** The elements with the text selected: lines or rows. */
  texts: Element[];
  /** The ayahs it touches, by anchor, in order; none for a word quoted elsewhere. */
  anchors: string[];
}

export function quranSelection(): QuranSelection | null {
  const selection = getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
  const range = selection.getRangeAt(0).cloneRange();
  // Dragged past a line's end, a selection may end at the start of whatever is next (or begin at an end).
  const box = (range.commonAncestorContainer instanceof Element ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement)!;
  const start = textAt(range.startContainer);
  if (!start || !(textAt(range.endContainer) || range.endOffset === 0)) return null;
  // Between two quotations there may be anything: only a mushaf page's text is all the Quran's.
  if (!box.closest(TEXT) && !box.closest("[data-reader]")) return null;
  // Lines and rows are taken, not the pieces inside them.
  const outer = (el: Element) => el.closest(".mushaf-line, .q-row, .q-hero") ?? el;
  const texts = box.closest(TEXT)
    ? [outer(box.closest(TEXT)!)]
    : [...new Set([...box.querySelectorAll(TEXT)].filter((el) => visible(el) && range.intersectsNode(el)).map(outer))];

  const words = texts
    .flatMap(tokensOf)
    .map((w) => ({ w, r: rangeOf(w) }))
    .filter(({ r }) => range.compareBoundaryPoints(Range.END_TO_START, r) < 0 && range.compareBoundaryPoints(Range.START_TO_END, r) > 0);
  if (!words.length) return null;

  // Whole words, each in both its forms.
  const snapped = rangeOf(words[0].w, words.at(-1)!.w);
  const form = (n: Text) => n.parentElement!.closest(".qf-std, .qf-hafs"); // the first of the two is Tanzil's
  const before = form(words[0].w.start[0]);
  if (before) snapped.setStartBefore(before.matches(".qf-hafs") ? before.previousElementSibling! : before);
  const after = form(words.at(-1)!.w.end[0]);
  if (after) snapped.setEndAfter(after.matches(".qf-std") ? after.nextElementSibling! : after);

  const parts = [
    ...new Set(
      words.flatMap(({ w }) => {
        const el = w.start[0].parentElement!.closest<HTMLElement>("[data-anchor]");
        return el ? [el] : [];
      }),
    ),
  ];
  const anchors = [...new Set(parts.map((el) => el.dataset.anchor!))].filter((a) => /a[1-9]/.test(a));
  // The last ayah whole, from its first word to its last: its number is selected with it.
  const lastAnchor = anchors.at(-1);
  if (lastAnchor) {
    const own = ayahParts(lastAnchor);
    const all = own.flatMap(tokensOf);
    const has = (w: Word | undefined) => !!w && words.some((x) => x.w.start[0] === w.start[0] && x.w.start[1] === w.start[1]);
    const end = own.at(-1)?.querySelector(".ayah-end");
    if (end && has(all[0]) && has(all.at(-1))) snapped.setEndAfter(end);
  }
  return { range: snapped, texts, anchors };
}

/** What a selection reads: rows apart, the lines of a page run together. */
export const selectionText = ({ range, texts }: QuranSelection, numbers: boolean) =>
  texts
    .map((el) => cleanText(el, { range, numbers }))
    .filter(Boolean)
    .join(texts[0].matches(".mushaf-line") ? " " : "\n");

/** What any other selection reads, with Tanzil's letters in the Quran's words it shows. */
export function plainSelection(): string {
  const selection = getSelection()!;
  let text = selection.toString();
  let at = 0;
  for (const el of document.querySelectorAll(".qf-hafs")) {
    if (!visible(el) || !selection.containsNode(el)) continue;
    const found = text.indexOf(el.textContent!, at);
    if (found < 0) continue;
    const std = el.previousElementSibling!.textContent!;
    text = text.slice(0, found) + std + text.slice(found + el.textContent!.length);
    at = found + std.length;
  }
  return text;
}
