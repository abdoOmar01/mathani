"use client";

import { useState } from "react";
import { QuranWord } from "@/components/AyahText";
import { BookParagraph, Credit, Loading, useDataFile } from "@/components/NuzulSections";
import { TajweedHighlight } from "@/components/TajweedHighlight";
import { WaqfGrades } from "@/components/WaqfGrades";
import { waqfFile, type DataMeta, type NuzulBook, type WaqfData, type WaqfNote, type WaqfStop } from "@/lib/ayah-data";
import { GRADE_MEANINGS } from "@/lib/waqf";

type MarkType = DataMeta["waqfTypes"][number];

/** A paragraph longer than this (characters) is folded after its start. */
const LONG = 260;

function Words({ words }: { words: string[] }) {
  return (
    <span className="quran text-lg">
      {words.map((w, i) => (
        <span key={i}>
          {i > 0 && " "}
          <QuranWord text={w} />
        </span>
      ))}
    </span>
  );
}

/** The mushaf's own mark at a place, with its name. */
function Mark({ type }: { type: MarkType }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted">
      في المصحف:
      <span className="rounded-md bg-accent-soft px-1.5 font-bold text-accent" title={type.rule}>
        {type.symbol}
      </span>
      {type.name}
    </span>
  );
}

function NoteBody({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > LONG;
  return (
    <div className="mt-1 leading-7">
      <div className={long && !open ? "line-clamp-3" : "space-y-1"}>
        {text.split("\n").map((p, i) => (
          <BookParagraph key={i} text={p} />
        ))}
      </div>
      {long && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation(); // not a tap on the row, which lights its words
            setOpen(!open);
          }}
          aria-expanded={open}
          className="text-accent underline"
        >
          {open ? "عرض أقل" : "عرض النص كاملًا"}
        </button>
      )}
    </div>
  );
}

/**
 * «الوقف والابتداء» of an ayah, in its order: each place al-Ashmuni rules on, with his grade for it, the
 * mushaf's mark there if it has one, and his reason; and the mushaf's marks he says nothing of. A row
 * highlights its words in the ayah.
 */
export function WaqfSection({
  surah,
  ayah,
  words,
  marks,
  types,
  count,
  book,
  target,
}: {
  surah: number;
  ayah: number;
  words: string[];
  marks: [word: number, type: string][];
  types: Map<string, MarkType>;
  count: number;
  book: NuzulBook;
  target: string;
}) {
  const state = useDataFile<WaqfData>(waqfFile(surah), count > 0);
  const markAt = (word: number) => marks.filter(([w]) => w === word).flatMap(([, t]) => types.get(t) ?? []);

  const notes = state.status === "done" ? state.data.notes : [];
  const mine = notes
    .map((note): { note: WaqfNote; stops: WaqfStop[] } => ({ note, stops: note[0].filter((s) => s[0] === ayah) }))
    .filter((n) => n.stops.length);
  const ruled = new Set(mine.flatMap((n) => n.stops.map((s) => s[2])));
  const rows: { at: number; row: React.ReactNode }[] = [
    ...mine.map(({ note: [, text, page, sourcePage], stops }, i) => ({
      at: stops[0][2],
      row: (
        <li
          key={`n${i}`}
          data-tj="waqf"
          data-tj-at={stops.map(([, from, to]) => `${from}-${to}`).join(" ")}
          tabIndex={0}
          className="tj-row rounded-xl border border-border bg-surface px-4 py-3 text-sm"
        >
          <ul className="space-y-1">
            {stops.map(([, from, to, grades, conditional]) => (
              <li key={to} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Words words={words.slice(from, to + 1)} />
                <WaqfGrades grades={grades} conditional={!!conditional} />
                {markAt(to).map((t) => (
                  <Mark key={t.key} type={t} />
                ))}
              </li>
            ))}
          </ul>
          {text && <NoteBody text={text} />}
          <Credit book={book} page={page} sourcePage={sourcePage} />
        </li>
      ),
    })),
    ...marks
      .filter(([word]) => !ruled.has(word))
      .map(([word, type], i) => ({
        at: word,
        row: (
          <li key={`m${i}`} data-tj="waqf" data-tj-at={`${word}-${word}`} tabIndex={0} className="tj-row rounded-xl border border-border bg-surface px-4 py-3 text-sm">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Words words={words.slice(word, word + 1)} />
              {types.get(type) && <Mark type={types.get(type)!} />}
            </p>
            <p className="mt-1 text-muted">{types.get(type)?.rule}</p>
          </li>
        ),
      })),
  ].sort((a, b) => a.at - b.at);

  return (
    <div className="space-y-3" data-tj-for={target} data-tj-box="waqf">
      <TajweedHighlight target={target} box="waqf" />
      {count > 0 && state.status !== "done" && <Loading state={state} what="الوقف والابتداء" />}
      {rows.length > 0 ? (
        <ul className="space-y-2">{rows.map((r) => r.row)}</ul>
      ) : (
        !count && <p className="text-sm text-muted">لا علامة وقف داخل هذه الآية في مصحف المدينة، ولم يذكر «{book.title}» فيها وقفًا.</p>
      )}
      <details className="text-sm">
        <summary className="cursor-pointer text-accent">مراتب الوقف عند الأشموني</summary>
        <dl className="mt-2 space-y-1 leading-7">
          {GRADE_MEANINGS.map(([grade, meaning]) => (
            <div key={grade}>
              <dt className="inline font-bold">{grade}:</dt> <dd className="inline text-muted">{meaning}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-1 text-muted">
          و«أتم» و«أكفى» و«أحسن» و«أصلح» أعلى من التام والكافي والحسن والصالح. و«بتفصيل»: أن الحكم يختلف باختلاف القراءة أو الإعراب أو
          التفسير أو قول العلماء، كما في نصه.
        </p>
      </details>
      <p className="text-xs text-muted">
        العلامات من مصحف المدينة النبوية (رواية حفص عن عاصم)، والمراتب والعلل من كتاب الأشموني؛ وهما اجتهادان قد يختلفان في الموضع الواحد.
      </p>
    </div>
  );
}
