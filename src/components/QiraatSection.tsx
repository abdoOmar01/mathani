"use client";

import Link from "next/link";
import { Fragment, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { QuranWord } from "@/components/AyahText";
import { TajweedHighlight } from "@/components/TajweedHighlight";
import {
  load,
  qiraatFile,
  quartersOn,
  type DataMeta,
  type NameSpan,
  type QiraatData,
  type QiraatItem,
  type QiraatQuarter,
  type QiraatReading,
  type Riwaya,
} from "@/lib/ayah-data";
import { readPref, subscribePrefs, writePref } from "@/lib/prefs";
import { arNum } from "@/lib/quran-text";

/**
 * The reader or rawi the section shows only the items of (a key of DataMeta qiraat.readers), saved on
 * the device.
 */
export const QIRAAT_READER_KEY = "qiraat-reader";
/** How pipeline/qiraat.ts marks a passage al-Sulami corrected. */
const CORRECTED = "[صُحِّح]";
const ADDED = "[زِيد]"; // a word the text dropped, put back (pipeline/qiraat.ts ADDED_BY_HAND)
const MARK = /(\[صُحِّح\]|\[زِيد\])/;
/** «والباقون بكذا»: the readers an item does not name. */
const REST = /الباقون|الباقين|باقي القراء/;

/** A spelling's letters without alef, hamza and marks, to tell a headword from the ayah's words. */
const skeleton = (s: string) =>
  s
    .replace(/[ىئ]/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ة/g, "ه")
    .replace(/[^\u0628-\u064A]|[اىـ]/g, "");

type State = { status: "loading" } | { status: "error" } | { status: "done"; data: QiraatData };

/** The surah's qira'at file (src/lib/ayah-data.ts). */
function useQiraat(surah: number): State & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ key: string; state: State }>({ key: "", state: { status: "loading" } });
  const key = `${surah}:${attempt}`;
  useEffect(() => {
    let live = true;
    load<QiraatData>(qiraatFile(surah)).then((r) => {
      if (live) setState({ key, state: r.ok ? { status: "done", data: r.data } : { status: "error" } });
    });
    return () => {
      live = false;
    };
  }, [key, surah]);
  return { ...(state.key === key ? state.state : { status: "loading" }), retry: () => setAttempt((n) => n + 1) };
}

type Meta = DataMeta["qiraat"];

/** The rawis a choice stands for: a reader's two, or the rawi chosen. */
const rawisOf = (meta: Meta, chosen: string) => {
  const own = meta.readers.filter((r) => r.reader === chosen && r.key !== chosen).map((r) => r.key);
  return own.length ? own : [chosen];
};
/** The reader of a key: itself for a reader, a rawi's reader. */
const readerOf = (meta: Meta, key: string) => meta.readers.find((r) => r.key === key)?.reader ?? key;

/** «عاصم، الكسائي، روح»: the rawis of a reading, a reader's name when both his rawis read it. */
function rawiNames(meta: Meta, rawis: string[]) {
  const out: string[] = [];
  for (const r of meta.readers.filter((x) => x.reader === x.key)) {
    const own = meta.readers.filter((x) => x.reader === r.key && x.key !== r.key);
    const mine = own.filter((x) => rawis.includes(x.key));
    if (mine.length === own.length) out.push(r.name);
    else out.push(...mine.map((x) => x.name));
  }
  return out.join("، ");
}

/**
 * The book's text with the readers it names set apart (each name's title is the reader or rawi in
 * full), the chosen reader's names highlighted, and al-Sulami's corrections marked.
 */
function BookText({ text, names, meta, chosen }: { text: string; names: NameSpan[]; meta: Meta; chosen: string }) {
  const byKey = new Map(meta.readers.map((r) => [r.key, r]));
  const out: ReactNode[] = [];
  let at = 0;
  const plain = (s: string, k: string) =>
    s.split(MARK).map((part, i) =>
      part === CORRECTED || part === ADDED ? (
        <span
          key={`${k}-${i}`}
          className="mx-0.5 rounded bg-gold/15 px-1 text-[0.7rem] text-gold"
          title={part === CORRECTED ? "صُحّح من تصويبات الشيخ أبي خالد السلمي على الكتاب" : "سقط من نص الكتاب هنا، وزيد من نظائره فيه"}
        >
          {part === CORRECTED ? "مُصحَّح" : "مَزيد"}
        </span>
      ) : (
        <Fragment key={`${k}-${i}`}>{part}</Fragment>
      ),
    );
  names.forEach(([start, end, keys], i) => {
    if (start < at) return;
    out.push(plain(text.slice(at, start), `t${i}`));
    const readers = keys.map((k) => byKey.get(k)).filter(Boolean);
    const full = readers.map((r) => (r!.reader === r!.key ? r!.name : `${r!.name} عن ${byKey.get(r!.reader)?.name}`)).join("، ");
    const mine = chosen && readers.some((r) => r!.key === chosen || r!.reader === chosen || r!.key === readerOf(meta, chosen));
    out.push(
      <span key={`n${i}`} title={full} className={`font-bold ${mine ? "rounded bg-accent-soft px-0.5 text-accent" : ""}`}>
        {text.slice(start, end)}
      </span>,
    );
    at = end;
  });
  out.push(plain(text.slice(at), "end"));
  return <>{out}</>;
}

/** Paragraphs of an item: the book's continuation lines, each with its names. */
function ItemText({ text, names, meta, chosen }: { text: string; names: NameSpan[]; meta: Meta; chosen: string }) {
  const paras: ReactNode[] = [];
  let offset = 0;
  for (const line of text.split("\n")) {
    const end = offset + line.length;
    const own = names.filter(([s, e]) => s >= offset && e <= end).map(([s, e, k]): NameSpan => [s - offset, e - offset, k]);
    paras.push(
      <p key={offset}>
        <BookText text={line} names={own} meta={meta} chosen={chosen} />
      </p>,
    );
    offset = end + 1;
  }
  return <div className="space-y-1">{paras}</div>;
}

/** «من «الكتاب» لفلان، ص ٤٤»: the page links to the book on Shamela. */
function Credit({ meta, page, sourcePage }: { meta: Meta; page: number; sourcePage: number }) {
  return (
    <a
      href={`${meta.book.url}/${sourcePage}`}
      className="text-xs text-muted underline hover:text-accent"
      target="_blank"
      rel="noopener"
      title={`«${meta.book.title}»، ص ${arNum(page)}`}
    >
      ص {arNum(page)}
    </a>
  );
}

/** The ten readers, then the two rawis of the one chosen (or of the chosen rawi's reader). */
function ReaderFilter({ meta, chosen }: { meta: Meta; chosen: string }) {
  const readers = meta.readers.filter((r) => r.reader === r.key);
  const reader = chosen && readerOf(meta, chosen);
  const rawis = reader ? meta.readers.filter((r) => r.reader === reader && r.key !== reader) : [];
  const chip = (key: string, label: string) => (
    <button
      key={key || "all"}
      type="button"
      aria-pressed={chosen === key}
      onClick={() => writePref(QIRAAT_READER_KEY, key)}
      className={`rounded-full border px-2.5 py-0.5 text-xs ${
        chosen === key ? "border-accent bg-accent text-surface" : "border-border hover:border-accent hover:text-accent"
      }`}
    >
      {label}
    </button>
  );
  return (
    <div className="mb-3 space-y-1.5">
      <div role="group" aria-label="اختر قارئًا" className="flex flex-wrap gap-1.5">
        {chip("", "كل القراء")}
        {readers.map((r) => chip(r.key, r.name))}
      </div>
      {rawis.length > 0 && (
        <div role="group" aria-label="أو أحد راوييه" className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted">راوياه:</span>
          {rawis.map((r) => chip(r.key, r.name))}
        </div>
      )}
    </div>
  );
}

/** The readings of a ruling, rawi by rawi, the chosen one's set apart. */
function Readings({ readings, meta, chosen }: { readings: QiraatReading[]; meta: Meta; chosen: string }) {
  const mine = chosen ? rawisOf(meta, chosen) : [];
  return (
    <ul className="mt-2 space-y-0.5 border-t border-border pt-2 text-[0.8rem] leading-6">
      {readings.map(([reading, rawis, note], i) => (
        <li key={i} className={mine.some((r) => rawis.includes(r)) ? "rounded bg-accent-soft px-1 text-accent" : ""}>
          <strong>{rawiNames(meta, rawis)}</strong>: {reading}
          {note && <span className="text-muted"> ({note})</span>}
        </li>
      ))}
    </ul>
  );
}

/** How the printed mushafs write the words: Hafs's text, then each other reading in its riwaya's font. */
function Forms({ forms, riwayat }: { forms: [string, string[]][]; riwayat: Riwaya[] }) {
  const name = (k: string) => (k === "hafs" ? "حفص" : (riwayat.find((r) => r.key === k)?.short ?? k));
  return (
    <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-muted">
      <span>في المصاحف:</span>
      {forms.map(([text, keys], i) => (
        <span key={i} className="inline-flex items-baseline gap-1.5">
          {keys[0] === "hafs" ? (
            <span className="quran text-base text-foreground">
              <QuranWord text={text} />
            </span>
          ) : (
            <span className="riwaya-text text-base text-foreground" data-r={keys[0]} lang="ar">
              {text}
            </span>
          )}
          <span>({keys.map(name).join("، ")})</span>
        </span>
      ))}
    </div>
  );
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : `${arNum(n)} ${many}`);

interface Props {
  surah: number;
  ayah: number;
  words: string[]; // the ayah's words (Tanzil), as indexed by the items
  meta: Meta;
  /** id of the AyahText (rendered with wordSpans) whose words a row highlights */
  target: string;
  /** the riwayat whose printed text the rows compare */
  riwayat: Riwaya[];
}

/**
 * «القراءات» of one ayah, from «البدور الزاهرة في القراءات العشر المتواترة»: the words read
 * differently by the ten readers (farsh) as rows, each showing the ayah's words it is about and the
 * book's text with the readers set apart; the readers' general rules at this ayah (usul) and what
 * holds for all of them folded below; then the lists of the quarter (الممال, المدغم) and its remarks.
 * A row highlights its words in the ayah, as the tajweed rows do. A reader chosen in the filter
 * keeps only the items that name him (directly or through a rawi or group) or give the reading of
 * «الباقون», and those true for all.
 */
export function QiraatSection({ surah, ayah, words, meta, target, riwayat }: Props) {
  const state = useQiraat(surah);
  const chosen = useSyncExternalStore(subscribePrefs, () => readPref(QIRAAT_READER_KEY) ?? "", () => "");

  if (state.status === "loading") return <p className="text-sm text-muted">جارٍ تحميل القراءات…</p>;
  if (state.status === "error") {
    return (
      <p className="text-sm">
        تعذّر تحميل القراءات. تحقّق من الاتصال ثم{" "}
        <button type="button" onClick={state.retry} className="text-accent underline">
          أعد المحاولة
        </button>
        .
      </p>
    );
  }

  const all = state.data.items.filter((i) => i[0] === ayah);
  // An item split into readings is the chosen's when one of them is his (by name or as «الباقون»);
  // otherwise, when it names his reader, or he reads it as «الباقون» do.
  const mine = chosen ? rawisOf(meta, chosen) : [];
  const reader = chosen && readerOf(meta, chosen);
  const isMine = (i: QiraatItem) => (i[11] ? i[11].some(([, rs]) => rs.some((r) => mine.includes(r))) : i[6].includes(reader) || REST.test(i[4]));
  // Not named, but one of «الباقين».
  const restOf = (i: QiraatItem) => isMine(i) && !i[6].includes(reader);
  const shown = chosen ? all.filter((i) => i[5] === "general" || isMine(i)) : all;
  const farsh = shown.filter((i) => i[5] === "farsh");
  const other = shown.filter((i) => i[5] !== "farsh");
  const quarters = quartersOn(state.data.quarters, surah, ayah);
  const readerName = meta.readers.find((r) => r.key === chosen)?.name;

  const row = (item: QiraatItem, k: number) => {
    const [, from, to, headword, text, , , names, page, sourcePage, repeat, readings, forms] = item;
    return (
      <li
        key={k}
        data-tj="qiraat"
        data-tj-at={`${from}-${to}`}
        tabIndex={0}
        className="tj-row rounded-xl border border-border bg-surface px-4 py-3 text-sm leading-7"
      >
        <span className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="quran tj-words qiraat-word text-lg">
            {words.slice(from, to + 1).map((w, j) => (
              <Fragment key={j}>
                {j > 0 && " "}
                <QuranWord text={w} />
              </Fragment>
            ))}
          </span>
          <span className="flex items-center gap-2">
            {chosen && restOf(item) && <span className="text-xs text-muted">{readerName} من «الباقين»</span>}
            {repeat === 1 && <span className="text-xs text-muted">ذُكرت في موضع قبله</span>}
            <Credit meta={meta} page={page} sourcePage={sourcePage} />
          </span>
        </span>
        {skeleton(headword) !== skeleton(words.slice(from, to + 1).join("")) && (
          <span className="block text-xs text-muted">
            في الكتاب: «{headword}»
          </span>
        )}
        <div className="mt-1">
          <ItemText text={text} names={names} meta={meta} chosen={chosen} />
        </div>
        {readings && <Readings readings={readings} meta={meta} chosen={chosen} />}
        {forms && forms.length > 1 && <Forms forms={forms} riwayat={riwayat} />}
      </li>
    );
  };

  const quarter = ([fs, fa, ts, ta, title, lines, names, page, sourcePage]: QiraatQuarter, k: number) => (
    <li key={k} className="rounded-xl border border-border bg-surface px-4 py-3 text-sm leading-7">
      <span className="flex items-baseline justify-between gap-3">
        <strong>{title === "فوائد" ? "فوائد" : `${title} في هذا الربع`}</strong>
        <Credit meta={meta} page={page} sourcePage={sourcePage} />
      </span>
      <span className="block text-xs text-muted">
        من {fs === surah ? "" : `${arNum(fs)}:`}
        {arNum(fa)} إلى {ts === surah ? "" : `${arNum(ts)}:`}
        {arNum(ta)}
      </span>
      <div className="mt-1 space-y-1">
        {lines.map((l, j) => (
          <p key={j}>
            <BookText text={l} names={names[j] ?? []} meta={meta} chosen={chosen} />
          </p>
        ))}
      </div>
    </li>
  );

  return (
    <div data-tj-for={target} data-tj-box="qiraat">
      <TajweedHighlight target={target} box="qiraat" />
      <ReaderFilter meta={meta} chosen={chosen} />
      {farsh.length ? (
        <ul className="space-y-2">{farsh.map(row)}</ul>
      ) : (
        <p className="text-sm text-muted">
          {chosen
            ? `لم يذكر الكتاب لـ${readerName} خلافًا في كلمات هذه الآية.`
            : all.length
              ? "لا خلاف بين القراء العشرة في كلمات هذه الآية غير الأصول أدناه."
              : "لم يذكر الكتاب في هذه الآية خلافًا بين القراء العشرة."}
        </p>
      )}
      {other.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer select-none text-sm text-muted hover:text-foreground">
            الأصول وما يعمّ القراء ({plural(other.length, "موضع واحد", "مواضع")})
          </summary>
          <ul className="mt-2 space-y-2">{other.map(row)}</ul>
        </details>
      )}
      {quarters.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer select-none text-sm text-muted hover:text-foreground">
            الممال والمدغم في هذا الربع
          </summary>
          <ul className="mt-2 space-y-2">{quarters.map(quarter)}</ul>
        </details>
      )}
      <p className="text-xs text-muted mt-2">
        القراءات العشر المتواترة من طريقي الشاطبية والدرة، من{" "}
        <Link href="/about" className="underline hover:text-accent">
          «{meta.book.title.replace(/ من طريقي.*$/, "")}»
        </Link>{" "}
        ل{meta.book.author}. الخلاصة تحت كل موضع مستخرجة آليًّا من نص الكتاب، والمعتمد نصه. مرّر على الموضع أو اضغط عليه
        لتمييز كلماته في الآية ·{" "}
        <Link href="/qiraat" className="underline hover:text-accent">
          القراء العشرة ورواتهم
        </Link>
      </p>
    </div>
  );
}
