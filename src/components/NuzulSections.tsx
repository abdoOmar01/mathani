"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  load,
  nuzulFile,
  nuzulOn,
  type BookNote,
  type DataMeta,
  type NaskhVerdict,
  type NuzulBook,
  type NuzulData,
} from "@/lib/ayah-data";
import { arNum, ayahInfoHref } from "@/lib/quran-text";

type State = { status: "loading" } | { status: "error" } | { status: "done"; data: NuzulData };

/** The surah's nuzul file (src/lib/ayah-data.ts), loaded only when the ayah has entries in it. */
function useNuzul(surah: number, has: boolean): State & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ key: string; state: State }>({ key: "", state: { status: "loading" } });
  const key = `${surah}:${attempt}`;
  useEffect(() => {
    if (!has) return;
    let live = true;
    load<NuzulData>(nuzulFile(surah)).then((r) => {
      if (live) setState({ key, state: r.ok ? { status: "done", data: r.data } : { status: "error" } });
    });
    return () => {
      live = false;
    };
  }, [key, surah, has]);
  const retry = () => setAttempt((n) => n + 1);
  return { ...(state.key === key ? state.state : { status: "loading" }), retry };
}

/** A paragraph of the book: its ayah quotes ({…}) set as Quran text. */
function BookParagraph({ text }: { text: string }) {
  const parts = text.split(/(\{[^{}]*\})/);
  return (
    <p>
      {parts.map((p, i) =>
        p.startsWith("{") && p.endsWith("}") ? (
          <span key={i} className="quran text-[1.1em]">
            ﴿{p.slice(1, -1)}﴾
          </span>
        ) : (
          p
        ),
      )}
    </p>
  );
}

function Notes({ notes }: { notes: BookNote[] }) {
  if (!notes.length) return null;
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-xs text-muted">الحواشي ({arNum(notes.length)})</summary>
      <ul className="mt-1 space-y-1 text-xs leading-6 text-muted">
        {notes.map(([page, text], i) => (
          <li key={i}>
            {text} <span className="whitespace-nowrap">(ص {arNum(page)})</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** «من «الكتاب» لفلان، ص ٤٤»: the page links to the book on Shamela. */
function Credit({ book, page, sourcePage }: { book: NuzulBook; page: number; sourcePage: number }) {
  return (
    <p className="mt-2 text-xs text-muted">
      من{" "}
      <Link href="/about" className="underline hover:text-accent">
        «{book.title}»
      </Link>{" "}
      ل{book.author}،{" "}
      <a href={`${book.url}/${sourcePage}`} className="underline hover:text-accent" target="_blank" rel="noopener">
        ص {arNum(page)}
      </a>
    </p>
  );
}

function Loading({ state, what }: { state: State & { retry: () => void }; what: string }) {
  if (state.status === "loading") return <p className="text-sm text-muted">جارٍ تحميل {what}…</p>;
  return (
    <p className="text-sm">
      تعذّر تحميل {what}. تحقّق من الاتصال ثم{" "}
      <button type="button" onClick={state.retry} className="text-accent underline">
        أعد المحاولة
      </button>
      .
    </p>
  );
}

const range = (from: number, to: number) => `${arNum(from)}–${arNum(to)}`;

/** «أسباب النزول» of an ayah: the narrations «الصحيح المسند من أسباب النزول» gives for it. */
export function AsbabSection({ surah, ayah, count, book }: { surah: number; ayah: number; count: number; book: NuzulBook }) {
  const state = useNuzul(surah, count > 0);
  if (!count) {
    return <p className="text-sm text-muted">لم يذكر «{book.title}» سببًا لنزول هذه الآية.</p>;
  }
  if (state.status !== "done") return <Loading state={state} what="أسباب النزول" />;
  return (
    <div className="space-y-3">
      {nuzulOn(state.data.asbab, ayah).map(([from, to, quote, paragraphs, notes, page, sourcePage], i) => (
        <article key={i} className="rounded-xl border border-border bg-surface px-4 py-3 text-sm leading-7">
          {from !== to && (
            <p className="mb-1 text-xs text-muted">
              في الآيات {range(from, to)}
              {quote && (
                <>
                  : <span className="quran text-sm text-foreground">﴿{quote.replace(/[{}]/g, "")}﴾</span>
                </>
              )}
            </p>
          )}
          <div className="space-y-2">
            {paragraphs.map((p, k) => (
              <BookParagraph key={k} text={p} />
            ))}
          </div>
          <Notes notes={notes} />
          <Credit book={book} page={page} sourcePage={sourcePage} />
        </article>
      ))}
      <p className="text-xs text-muted">
        يقتصر هذا الكتاب على ما صحّ إسناده عند مؤلفه من الروايات في أسباب النزول.
      </p>
    </div>
  );
}

/** Ibn al-Jawzi's position on the claim, as a badge: his opinion, not a ruling. */
const VERDICT: Record<NaskhVerdict, { label: string; tone: string }> = {
  rejects: { label: "محكمة عند ابن الجوزي: ردّ دعوى النسخ", tone: "bg-accent-soft text-accent" },
  affirms: { label: "منسوخة عند ابن الجوزي", tone: "bg-gold/15 text-gold" },
  partial: { label: "نُسخ بعض حكمها عند ابن الجوزي", tone: "bg-gold/15 text-gold" },
  undecided: { label: "ذكر ابن الجوزي الأقوال ولم يرجّح", tone: "bg-background text-muted" },
  reported: { label: "نقل ابن الجوزي القول بنسخها دون تعقيب", tone: "bg-background text-muted" },
};

/** «الناسخ والمنسوخ» of an ayah: what «نواسخ القرآن» says of the claim that it was abrogated. */
export function NaskhSection({
  surah,
  ayah,
  count,
  book,
  surahs,
}: {
  surah: number;
  ayah: number;
  count: number;
  book: NuzulBook;
  surahs: DataMeta["surahs"];
}) {
  const state = useNuzul(surah, count > 0);
  if (!count) {
    return <p className="text-sm text-muted">لم يذكر ابن الجوزي في «{book.title}» دعوى نسخٍ لهذه الآية.</p>;
  }
  if (state.status !== "done") return <Loading state={state} what="الناسخ والمنسوخ" />;
  return (
    <div className="space-y-3">
      {nuzulOn(state.data.naskh, ayah).map(([from, to, paragraphs, notes, page, sourcePage, abrogating, verdict], i) => (
        <article key={i} className="rounded-xl border border-border bg-surface px-4 py-3 text-sm leading-7">
          <p className={`inline-block rounded-full px-3 py-0.5 text-xs font-bold ${VERDICT[verdict].tone}`}>{VERDICT[verdict].label}</p>
          <p className="mt-2">
            ادُّعي نسخ {from === to ? "هذه الآية" : `الآيات ${range(from, to)}`}
            {abrogating.length > 0 ? (
              <>
                ، وذُكر في ناسخها:{" "}
                {abrogating.map((r, k) => {
                  const [s, a] = r.split(":").map(Number);
                  return (
                    <span key={r}>
                      {k > 0 && "، "}
                      <Link href={ayahInfoHref(s, a)} className="text-accent underline">
                        {s === surah ? "" : `${surahs[s - 1].name} `}
                        {arNum(a)}
                      </Link>
                    </span>
                  );
                })}
                .
              </>
            ) : /آية السيف/.test(paragraphs.join(" ")) ? (
              "، وذُكر في ناسخها آية السيف."
            ) : (
              "."
            )}
          </p>
          <details className="mt-2">
            <summary className="cursor-pointer text-accent">كلام ابن الجوزي فيها</summary>
            <div className="mt-2 space-y-2">
              {paragraphs.map((p, k) => (
                <BookParagraph key={k} text={p} />
              ))}
            </div>
            <Notes notes={notes} />
          </details>
          <Credit book={book} page={page} sourcePage={sourcePage} />
        </article>
      ))}
      <p className="text-xs text-muted">
        حكاية لدعوى النسخ ولرأي ابن الجوزي فيها، لا حكمٌ بها؛ وقد ردّ أكثر ما ادُّعي نسخه.
      </p>
    </div>
  );
}
