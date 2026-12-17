import Link from "next/link";
import { Fragment } from "react";
import { QuranWord } from "@/components/AyahText";
import { TajweedHighlight } from "@/components/TajweedHighlight";
import type { AyahData } from "@/lib/ayah-data";

interface Props {
  entries: AyahData["gharib"]; // [headword, meaning, first word, last word]
  words: string[]; // the ayah's words (Tanzil), as indexed by the entries
  /** id of the AyahText (rendered with wordSpans) whose words a row highlights */
  target: string;
}

/**
 * «غريب الكلمات» of one ayah, from «السراج في بيان غريب القرآن»: each explained word with its
 * meaning, in the book's order. A word found in the ayah is shown as the ayah writes it, and
 * hovering, focusing or tapping its row highlights it there (TajweedHighlight, as the tajweed rows).
 */
export function GharibSection({ entries, words, target }: Props) {
  if (!entries.length) {
    return <p className="text-sm text-muted">لم يذكر «السراج» كلمات غريبة في هذه الآية.</p>;
  }
  return (
    <div data-tj-for={target} data-tj-box="gharib">
      <TajweedHighlight target={target} box="gharib" />
      <ul className="space-y-2">
        {entries.map(([headword, meaning, from, to], i) => {
          const located = from >= 0;
          return (
            <li
              key={i}
              {...(located ? { "data-tj": "gharib", "data-tj-at": `${from}-${to}`, tabIndex: 0 } : {})}
              className={`${located ? "tj-row " : ""}rounded-xl border border-border bg-surface px-4 py-3 text-sm`}
            >
              <span className="quran tj-words gharib-word text-lg">
                {located
                  ? words.slice(from, to + 1).map((w, k) => (
                      <Fragment key={k}>
                        {k > 0 && " "}
                        <QuranWord text={w} />
                      </Fragment>
                    ))
                  : headword}
              </span>
              <span className="mt-1 block leading-7">{meaning}</span>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted mt-2">
        من{" "}
        <Link href="/about" className="underline hover:text-accent">
          «السراج في بيان غريب القرآن»
        </Link>{" "}
        لمحمد بن عبد العزيز الخضيري. مرّر على الكلمة أو اضغط عليها لتمييزها في الآية.
      </p>
    </div>
  );
}
