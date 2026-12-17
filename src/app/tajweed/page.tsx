import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { QuranWord } from "@/components/AyahText";
import { getSurahs, getTajweedRules, getTajweedStats } from "@/lib/db";
import { arNum, ayahInfoHref, tokenize } from "@/lib/quran-text";

export const metadata: Metadata = {
  title: "أحكام التجويد",
  description: "أحكام التجويد المبيَّنة في صفحة كل آية برواية حفص عن عاصم: شرحها وألوانها ومواضعها",
};

/** Reference for the tajweed section of the ayah pages: each rule, its colour, how often it occurs, a first example. */
export default function TajweedPage() {
  const rules = getTajweedRules();
  const stats = new Map(getTajweedStats().map((s) => [s.rule, s]));
  const names = getSurahs().map((s) => s.name_ar);

  const item = (r: (typeof rules)[number]) => {
    const s = stats.get(r.key);
    const words = s ? tokenize(s.text_uthmani).flatMap((t) => (t.kind === "word" ? [t.text] : [])) : [];
    return (
      <li key={r.key} data-tj={r.key} className="rounded-xl border border-border bg-surface px-4 py-3 text-sm">
        <span className="flex flex-wrap items-center gap-2">
          <span className="tj-dot" aria-hidden />
          <h2 className="font-bold text-base">{r.name}</h2>
          {s && <span className="text-xs text-muted">{arNum(s.n)} موضعًا في القرآن</span>}
        </span>
        <p className="mt-1">{r.description}</p>
        {s && (
          <p className="mt-1 text-muted">
            أول مواضعه:{" "}
            <span className="quran tj-words text-lg">
              {words.slice(s.word_from, s.word_to + 1).map((w, i) => (
                <Fragment key={i}>
                  {i > 0 && " "}
                  <QuranWord text={w} />
                </Fragment>
              ))}
            </span>{" "}
            <Link href={ayahInfoHref(s.surah, s.ayah)} className="text-accent hover:underline">
              ({names[s.surah - 1]} {arNum(s.ayah)})
            </Link>
          </p>
        )}
      </li>
    );
  };

  return (
    <article className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold mb-1">أحكام التجويد</h1>
        <p className="text-sm text-muted leading-7">
          في صفحة كل آية قسمٌ يبيّن أحكام التجويد فيها وكلماتها، برواية حفص عن عاصم. هذه الأحكام وألوانها. وتختلف
          بعض الأحكام بين القراءات، فلا تصح هذه المواضع إلا لرواية حفص.
        </p>
      </header>
      <ul className="space-y-2">{rules.filter((r) => !r.minor).map(item)}</ul>
      <section className="space-y-2">
        <h2 className="text-lg font-bold">أحكام شائعة</h2>
        <p className="text-sm text-muted">ترد في أكثر الآيات، فتُطوى في صفحة الآية تحت «أحكام أخرى».</p>
        <ul className="space-y-2">{rules.filter((r) => r.minor).map(item)}</ul>
      </section>
      <p className="text-xs text-muted">
        المواضع من نص التجويد في بيانات <a href="https://quran.com" className="underline">Quran.com</a>، مطابَقةً لكلمات نص
        تنزيل. انظر <Link href="/about" className="underline">المصادر والتراخيص</Link>.
      </p>
    </article>
  );
}
