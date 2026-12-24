import Link from "next/link";
import type { ReactNode } from "react";
import { arNum, hafsWord, tokenize, type TajweedRun } from "@/lib/quran-text";
import type { WaqfType } from "@/lib/db";
import { samePhrase } from "@/lib/gharib";

interface Props {
  text: string;
  number: number;
  waqfTypes: Map<string, WaqfType>; // keyed by mark character
  className?: string;
  id?: string; // lets copy/share buttons find this ayah's text
  href?: string; // makes the end-of-ayah sign a link (mushaf page view)
  anchor?: string; // where the reader can scroll to (data-anchor, see ScrollToHash)
  /** Only words from..to (word indexes, as waqf_marks.word_index); to = word count includes the end sign. */
  from?: number;
  to?: number;
  /** Wraps each word in <span data-w={index}> so it can be highlighted (the ayah page's tajweed). */
  wordSpans?: boolean;
  /** The tajweed runs of each word, by word index (tajweedRuns); coloured when html[data-tjcolor]. */
  tajweed?: Record<number, TajweedRun[]>;
  /**
   * The غريب words, by word index: the keys of their entries (gharibWordKeys). Each is wrapped in
   * <span class="gh" data-gh>, underlined and opening its meaning when html[data-gharib] (GharibPopup);
   * what is between two words of one entry is in .gh-gap, for the line to go on under it.
   */
  gharib?: Record<number, string>;
  /**
   * The words in a span another ayah shares (المتشابه اللفظي), by word index: the keys of their spans
   * (mutashabihWordKeys). Each is wrapped in <span class="mt" data-mt>, underlined and listing the
   * places when html[data-mutashabih] (GharibPopup).
   */
  mutashabih?: Record<number, string>;
  /** With href: the end sign opens the ayah's menu (AyahMenu), which needs its id and surah name. */
  menu?: { id: number; surahName: string };
}

/** A word's text with its tajweed runs in <span data-tjc> (coloured when html[data-tjcolor]). */
function withRuns(text: string, runs: TajweedRun[] | undefined, key = ""): ReactNode[] {
  if (!runs) return [text];
  const out: ReactNode[] = [];
  let at = 0;
  for (const [start, end, rule] of runs) {
    if (start > at) out.push(text.slice(at, start));
    out.push(
      <span key={key + start} data-tjc={rule}>
        {text.slice(start, end)}
      </span>,
    );
    at = end;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

/**
 * A word of Tanzil's text, with its form for the Madinah font where that differs (see hafsWord).
 * The two forms have the same length (one character for another), so the tajweed runs fit both.
 */
function wordParts(text: string, runs: TajweedRun[] | undefined, key = ""): ReactNode[] {
  const hafs = hafsWord(text);
  if (!hafs) return withRuns(text, runs, key);
  return [
    <span key={`${key}s`} className="qf-std">
      {withRuns(text, runs)}
    </span>,
    <span key={`${key}h`} className="qf-hafs">
      {withRuns(hafs, runs)}
    </span>,
  ];
}

export const QuranWord = ({ text, runs }: { text: string; runs?: TajweedRun[] }) => <>{wordParts(text, runs)}</>;

/**
 * Renders one ayah in Uthmani script. Pause marks show an explanation on hover/focus; the text
 * comes from <WaqfDefinitions>, which must be on the page.
 *
 * Its words go out as bare text, with no element or fragment around each: the 604 mushaf pages hold every
 * ayah twice, and a wrapper costs more than the word in it.
 */
export function AyahText({ text, number, waqfTypes, className = "", id, href, anchor, from = 0, to = Infinity, wordSpans, menu, tajweed, gharib, mutashabih }: Props) {
  const tokens = tokenize(text);
  const wordCount = tokens.reduce((n, t) => (t.kind === "word" ? n + 1 : n), 0);
  // Marks belong to the word before them (a rub sign, which comes first, to the first word).
  const owner = (t: (typeof tokens)[number]) =>
    t.kind === "word" ? t.index : t.kind === "waqf" ? Math.max(t.afterWord, 0) : -1;
  const inRange = tokens.map((t, i) => {
    let o = owner(t);
    for (let k = i - 1; o < 0 && k >= 0; k--) o = owner(tokens[k]); // sajda: the word before
    o = Math.max(o, 0);
    return o >= from && o <= to;
  });
  // A piece ends where a word does, and the next begins with the space: in one piece, Amiri's font takes some
  // words and the space after them as one shape, and the mark of the word recited (WordHighlight) covers both.
  const out: ReactNode[] = [];
  const add = (...parts: ReactNode[]) => {
    for (const p of parts) {
      const last = out.at(-1);
      if (p !== " " && typeof p === "string" && typeof last === "string") out[out.length - 1] = last + p;
      else out.push(p);
    }
  };
  /** Whether the word after this one, on the same line, is of the same غريب entry. */
  const goesOn = (word: number) => word < to && samePhrase(gharib?.[word], gharib?.[word + 1]);
  const space = (i: number, word: number) => (goesOn(word) ? <span key={`${i}s`} className="gh-gap"> </span> : " ");
  tokens.forEach((t, i) => {
    if (!inRange[i]) return;
    switch (t.kind) {
      case "word": {
        const keys = gharib?.[t.index];
        const spans = mutashabih?.[t.index];
        let parts = wordParts(t.text, tajweed?.[t.index], `${i}.`);
        if (keys) {
          parts = [
            <span key={i} className="gh" data-gh={keys}>
              {parts}
            </span>,
          ];
        }
        if (spans) {
          parts = [
            <span key={i} className="mt" data-mt={spans}>
              {parts}
            </span>,
          ];
        }
        if (wordSpans) {
          parts = [
            <span key={i} data-w={t.index}>
              {parts}
            </span>,
          ];
        }
        add(...parts);
        // No space before a following mark: the mark's span starts with a no-break space.
        const next = tokens[i + 1]?.kind;
        if (next !== "waqf" && next !== "sajda") add(space(i, t.index));
        break;
      }
      case "waqf": {
        const w = waqfTypes.get(t.code);
        // The mark is a combining character; a no-break space is its base so it never starts a line.
        add(
          <span
            key={i}
            className={`waqf waqf-${w?.key ?? "unknown"}${goesOn(t.afterWord) ? " gh-gap" : ""}`}
            tabIndex={0}
            role="note"
            aria-label={w?.name}
            aria-describedby={w ? `waqf-desc-${w.key}` : undefined}
          >
            {"\u00A0" + t.code}
          </span>,
          space(i, t.afterWord),
        );
        break;
      }
      case "rub":
        add(
          <span key={i} className="text-gold" title="بداية ربع حزب">
            ۞{" "}
          </span>,
        );
        break;
      case "sajda":
        add(
          <span key={i} className="waqf sajda-mark" tabIndex={0} role="note" aria-label="موضع سجدة تلاوة">
            {"\u00A0۩"}{" "}
          </span>,
        );
    }
  });
  return (
    <span id={id} data-anchor={anchor} className={className ? `quran ${className}` : "quran"}>
      {out}
      {to < wordCount ? null : href ? (
        // The sign itself is drawn by CSS from data-n, in the form the chosen font expects (.ayah-end).
        <Link
          href={href}
          className="ayah-end"
          data-n={arNum(number)}
          data-ayah-menu={menu?.id}
          data-name={menu?.surahName}
          aria-haspopup={menu ? "dialog" : undefined}
          aria-label={menu ? `الآية ${number}: التفسير والحفظ والنسخ` : `الآية ${number}: التفسير وعلوم الآية`}
        />
      ) : (
        <span className="ayah-end" data-n={arNum(number)} role="img" aria-label={`الآية ${arNum(number)}`} />
      )}
    </span>
  );
}
