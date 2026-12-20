"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { MarkedWords } from "@/components/MarkedWords";
import { Credit, Loading, useDataFile } from "@/components/NuzulSections";
import { TajweedHighlight } from "@/components/TajweedHighlight";
import {
  mutashabihFile,
  type DataMeta,
  type MutashabihData,
  type MutashabihNote,
  type MutashabihPair,
  type NuzulBook,
} from "@/lib/ayah-data";
import { placesCount } from "@/lib/mutashabih";
import { arNum, ayahInfoHref } from "@/lib/quran-text";

/** Pairs shown before «عرض الباقي». */
const SHOWN = 8;

/** «الأعراف ١٦٠» (or «الآية ٦١» in the same surah), linking to that ayah's page. */
function PlaceLink({ surah, ayah, here, surahs }: { surah: number; ayah: number; here: number; surahs: DataMeta["surahs"] }) {
  return (
    <Link href={ayahInfoHref(surah, ayah)} className="text-accent underline whitespace-nowrap">
      {surah === here ? `الآية ${arNum(ayah)}` : `${surahs[surah - 1].name} ${arNum(ayah)}`}
    </Link>
  );
}

/** A pair: this ayah's span and the other place, each with the words that differ marked. */
export function PairRow({ pair, words, surah, surahs }: { pair: MutashabihPair; words: string[]; surah: number; surahs: DataMeta["surahs"] }) {
  const [, from, to, diffs, [os, oa, start, otherWords, ofrom, oto, odiffs]] = pair;
  const exact = !diffs.length && !odiffs.length;
  return (
    <li data-tj="mutashabih" data-tj-at={`${from}-${to}`} tabIndex={0} className="tj-row rounded-xl border border-border bg-surface px-4 py-3 text-sm">
      {exact ? (
        <p className="mb-1 text-xs text-muted">
          بلفظها في <PlaceLink surah={os} ayah={oa} here={surah} surahs={surahs} />:
        </p>
      ) : (
        <>
          <p className="mb-1 text-xs text-muted">هنا:</p>
          <p className="text-lg leading-loose">
            <MarkedWords words={words.slice(from, to + 1)} start={from} diffs={diffs} />
          </p>
          <p className="mb-1 mt-2 text-xs text-muted">
            وفي <PlaceLink surah={os} ayah={oa} here={surah} surahs={surahs} />:
          </p>
        </>
      )}
      <p className="text-lg leading-loose">
        <MarkedWords words={otherWords} start={start} from={ofrom} to={oto} diffs={odiffs} />
      </p>
    </li>
  );
}

/** A note's text, its quotes set as Quran text, a quote of another ayah linking to it. */
export function NoteText({ note, surah, ayah }: { note: MutashabihNote; surah: number; ayah: number | null }) {
  const [, , text, quotes] = note;
  const parts: React.ReactNode[] = [];
  let at = 0;
  const placed = new Map(quotes.map((q) => [q[0], q]));
  for (const m of text.matchAll(/\{[^{}]*\}/g)) {
    parts.push(text.slice(at, m.index));
    const q = placed.get(m.index);
    const quote = <span className="quran text-[1.1em]">﴿{m[0].slice(1, -1).trim()}﴾</span>;
    const elsewhere = q && !(q[2] === surah && q[3] === ayah);
    parts.push(
      elsewhere ? (
        <Link key={m.index} href={ayahInfoHref(q[2], q[3])} className="mt-quote" title={`${q[2]}:${q[3]}`}>
          {quote}
        </Link>
      ) : (
        <Fragment key={m.index}>{quote}</Fragment>
      ),
    );
    at = m.index + m[0].length;
  }
  parts.push(text.slice(at));
  return <p>{parts}</p>;
}

/**
 * «المتشابه اللفظي» of an ayah: the places other ayahs share its wording, near ones first (the words
 * that differ marked on both sides), then the spans repeated word for word in many places, then
 * al-Karmani's explanation of why the wording differs. A row highlights its span in the ayah.
 */
export function MutashabihSection({
  surah,
  ayah,
  words,
  counts,
  book,
  surahs,
  target,
}: {
  surah: number;
  ayah: number;
  words: string[];
  counts: [places: number, notes: number];
  book: NuzulBook;
  surahs: DataMeta["surahs"];
  target: string;
}) {
  const state = useDataFile<MutashabihData>(mutashabihFile(surah), counts[0] + counts[1] > 0);
  const [all, setAll] = useState(false);
  if (!counts[0] && !counts[1]) {
    return <p className="text-sm text-muted">لا تشترك هذه الآية في ألفاظها مع آية أخرى.</p>;
  }
  if (state.status !== "done") return <Loading state={state} what="المتشابه" />;
  const { pairs, groups, notes } = state.data;
  const mine = pairs.filter((p) => p[0] === ayah);
  const myGroups = groups
    .map(([w, places]) => ({ words: w, places, here: places.filter(([s, a]) => s === surah && a === ayah) }))
    .filter((g) => g.here.length)
    .sort((x, y) => y.words.length - x.words.length);
  const myNotes = notes.filter((n) => n[1] === ayah);
  const shown = all ? mine : mine.slice(0, SHOWN);
  return (
    <div className="space-y-4" data-tj-for={target} data-tj-box="mutashabih">
      <TajweedHighlight target={target} box="mutashabih" />
      {mine.length > 0 && (
        <ul className="space-y-2">
          {shown.map((p, i) => (
            <PairRow key={i} pair={p} words={words} surah={surah} surahs={surahs} />
          ))}
        </ul>
      )}
      {mine.length > SHOWN && (
        <button type="button" onClick={() => setAll(!all)} className="text-sm text-accent underline">
          {all ? "عرض أقل" : `عرض الباقي (${arNum(mine.length - SHOWN)})`}
        </button>
      )}
      {myGroups.length > 0 && (
        <details open={!mine.length}>
          <summary className="cursor-pointer text-sm text-accent">عبارات تكررت بلفظها في مواضع كثيرة ({arNum(myGroups.length)})</summary>
          <ul className="mt-2 space-y-2">
            {myGroups.map((g, i) => (
              <li
                key={i}
                data-tj="mutashabih"
                data-tj-at={g.here.map(([, , f, t]) => `${f}-${t}`).join(" ")}
                tabIndex={0}
                className="tj-row rounded-xl border border-border bg-surface px-4 py-3 text-sm"
              >
                <p className="text-lg leading-loose">
                  <MarkedWords words={g.words} diffs={[]} />
                </p>
                <p className="mt-1 text-xs text-muted">تكررت في {placesCount(g.places.length)}:</p>
                <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  {g.places
                    .filter(([s, a], k, list) => !(s === surah && a === ayah) && list.findIndex(([s2, a2]) => s2 === s && a2 === a) === k)
                    .map(([s, a]) => (
                      <PlaceLink key={`${s}:${a}`} surah={s} ayah={a} here={surah} surahs={surahs} />
                    ))}
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}
      {myNotes.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold">توجيه المتشابه</h3>
          {myNotes.map((n) => (
            <article key={n[0]} className="rounded-xl border border-border bg-surface px-4 py-3 text-sm leading-7">
              <NoteText note={n} surah={surah} ayah={ayah} />
              <Credit book={book} page={n[4]} sourcePage={n[5]} />
            </article>
          ))}
        </div>
      )}
      <p className="text-xs text-muted">
        المواضع مستخرجة من نص المصحف نفسه: كل آيتين اشتركتا في جملة من الألفاظ، وما اختلف بينهما مُعلَّم. مرّر على الموضع أو اضغط عليه
        لتمييزه في الآية.
        {myNotes.length > 0 && " والتوجيه من كتاب الكرماني."}{" "}
        <Link href={`/mutashabihat/?s=${surah}#a${ayah}`} className="underline hover:text-accent">
          متشابه السورة كلها
        </Link>
        .
      </p>
    </div>
  );
}
