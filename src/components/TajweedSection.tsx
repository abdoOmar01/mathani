import Link from "next/link";
import { Fragment } from "react";
import { QuranWord } from "@/components/AyahText";
import { TajweedHighlight } from "@/components/TajweedHighlight";
import type { AyahData, DataMeta } from "@/lib/ayah-data";
import { arNum } from "@/lib/quran-text";

interface Props {
  marks: AyahData["tajweed"]; // [rule, first word, last word]
  rules: DataMeta["tajweedRules"]; // in display order
  words: string[]; // the ayah's words (Tanzil), as indexed by the marks
  /** id of the AyahText (rendered with wordSpans) whose words a rule highlights */
  target: string;
}

/**
 * «أحكام التجويد» of one ayah: one row per rule with the words it applies to, the very common
 * rules folded under «أحكام أخرى». Hovering, focusing or tapping a row highlights its words in the
 * ayah (TajweedHighlight). Server-rendered; the rows carry their places as data-tj-at="9-10 34-35".
 */
export function TajweedSection({ marks, rules, words, target }: Props) {
  const groups = rules
    .map((r) => ({ rule: r, places: marks.filter((m) => m[0] === r.key).map(([, from, to]) => ({ from, to })) }))
    .filter((g) => g.places.length);
  const major = groups.filter((g) => !g.rule.minor);
  const minor = groups.filter((g) => g.rule.minor);

  const row = ({ rule, places }: (typeof groups)[number]) => (
    <li
      key={rule.key}
      data-tj={rule.key}
      data-tj-at={places.map((p) => `${p.from}-${p.to}`).join(" ")}
      tabIndex={0}
      className="tj-row rounded-xl border border-border bg-surface px-4 py-3 text-sm"
    >
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="tj-dot" aria-hidden />
        <strong>{rule.name}</strong>
        {places.length > 1 && <span className="text-xs text-muted">({arNum(places.length)})</span>}
        <span className="quran tj-words text-lg">
          {places.map((p, i) => (
            <Fragment key={i}>
              {/* In the text font: the Madinah font draws «،» as a dotted circle. */}
              {i > 0 && <span className="font-sans text-muted text-sm"> ، </span>}
              {words.slice(p.from, p.to + 1).map((w, k) => (
                <Fragment key={k}>
                  {k > 0 && " "}
                  <QuranWord text={w} />
                </Fragment>
              ))}
            </Fragment>
          ))}
        </span>
      </span>
      <span className="mt-1 block text-muted">{rule.description}</span>
    </li>
  );

  return (
    <div data-tj-for={target} data-tj-box="tajweed">
      <TajweedHighlight target={target} />
      {major.length ? (
        <ul className="space-y-2">{major.map(row)}</ul>
      ) : (
        <p className="text-sm text-muted">لا أحكام في هذه الآية غير الأحكام الشائعة أدناه.</p>
      )}
      {minor.length > 0 && (
        <details className="tj-minor mt-2">
          <summary className="cursor-pointer select-none text-sm text-muted hover:text-foreground">
            أحكام أخرى ({minor.map((g) => g.rule.name).join("، ")})
          </summary>
          <ul className="mt-2 space-y-2">{minor.map(row)}</ul>
        </details>
      )}
      <p className="text-xs text-muted mt-2">
        بحسب رواية حفص عن عاصم. مرّر على الحكم أو اضغط عليه لتلوين كلماته في الآية ·{" "}
        <Link href="/tajweed" className="underline hover:text-accent">
          شرح الأحكام وألوانها
        </Link>
      </p>
    </div>
  );
}
