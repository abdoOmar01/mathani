import Link from "next/link";
import { Fragment } from "react";
import { ayahEnd, tokenize } from "@/lib/quran-text";
import type { WaqfType } from "@/lib/db";

interface Props {
  text: string;
  number: number;
  waqfTypes: Map<string, WaqfType>; // keyed by mark character
  className?: string;
  id?: string; // lets copy/share buttons find this ayah's text
  href?: string; // makes the end-of-ayah sign a link (mushaf page view)
}

/**
 * Renders one ayah in Uthmani script. Pause marks show an explanation on hover/focus; the text
 * comes from <WaqfDefinitions>, which must be on the page.
 */
export function AyahText({ text, number, waqfTypes, className = "", id, href }: Props) {
  const tokens = tokenize(text);
  return (
    <span id={id} className={`quran ${className}`}>
      {tokens.map((t, i) => {
        switch (t.kind) {
          case "word": {
            // No space before a following mark: the mark's span starts with a no-break space.
            const next = tokens[i + 1]?.kind;
            const glued = next === "waqf" || next === "sajda";
            return <Fragment key={i}>{glued ? t.text : `${t.text} `}</Fragment>;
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
      {href ? (
        <Link href={href} className="ayah-end hover:opacity-70" aria-label={`الآية ${number}: التفسير وعلوم الآية`}>
          {ayahEnd(number)}
        </Link>
      ) : (
        <span className="ayah-end">{ayahEnd(number)}</span>
      )}
    </span>
  );
}
