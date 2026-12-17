import Link from "next/link";
import { Fragment } from "react";
import { arNum, hafsWord, tokenize } from "@/lib/quran-text";
import type { WaqfType } from "@/lib/db";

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
}

/** A word of Tanzil's text, with its form for the Madinah font where that differs (see hafsWord). */
export function QuranWord({ text }: { text: string }) {
  const hafs = hafsWord(text);
  if (!hafs) return text;
  return (
    <>
      <span className="qf-std">{text}</span>
      <span className="qf-hafs">{hafs}</span>
    </>
  );
}

/**
 * Renders one ayah in Uthmani script. Pause marks show an explanation on hover/focus; the text
 * comes from <WaqfDefinitions>, which must be on the page.
 */
export function AyahText({ text, number, waqfTypes, className = "", id, href, anchor, from = 0, to = Infinity, wordSpans }: Props) {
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
  return (
    <span id={id} data-anchor={anchor} className={`quran ${className}`}>
      {tokens.map((t, i) => {
        if (!inRange[i]) return null;
        switch (t.kind) {
          case "word": {
            // No space before a following mark: the mark's span starts with a no-break space.
            const next = tokens[i + 1]?.kind;
            const glued = next === "waqf" || next === "sajda";
            return (
              <Fragment key={i}>
                {wordSpans ? (
                  <span data-w={t.index}>
                    <QuranWord text={t.text} />
                  </span>
                ) : (
                  <QuranWord text={t.text} />
                )}
                {glued ? null : " "}
              </Fragment>
            );
          }
          case "waqf": {
            const w = waqfTypes.get(t.code);
            // The mark is a combining character; a no-break space is its base so it never starts a line.
            return (
              <Fragment key={i}>
                <span
                  className={`waqf waqf-${w?.key ?? "unknown"}`}
                  tabIndex={0}
                  role="note"
                  aria-label={w?.name}
                  aria-describedby={w ? `waqf-desc-${w.key}` : undefined}
                >
                  {" " + t.code}
                </span>{" "}
              </Fragment>
            );
          }
          case "rub":
            return (
              <span key={i} className="text-gold" title="بداية ربع حزب">
                ۞{" "}
              </span>
            );
          case "sajda":
            return (
              <span key={i} className="waqf sajda-mark" tabIndex={0} role="note" aria-label="موضع سجدة تلاوة">
                {" ۩"}{" "}
              </span>
            );
        }
      })}
      {to < wordCount ? null : href ? (
        // The sign itself is drawn by CSS from data-n, in the form the chosen font expects (.ayah-end).
        <Link
          href={href}
          className="ayah-end hover:opacity-70"
          data-n={arNum(number)}
          aria-label={`الآية ${number}: التفسير وعلوم الآية`}
        />
      ) : (
        <span className="ayah-end" data-n={arNum(number)} role="img" aria-label={`الآية ${arNum(number)}`} />
      )}
    </span>
  );
}
