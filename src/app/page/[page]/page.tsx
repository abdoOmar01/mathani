import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { notFound } from "next/navigation";
import { AyahText } from "@/components/AyahText";
import { MushafFit } from "@/components/MushafFit";
import { PageKeys } from "@/components/PageKeys";
import { SurahBanner } from "@/components/SurahBanner";
import { TrackReading } from "@/components/ReadingProgress";
import { getAyahsOfPage, getMushafLines, getSurahs, getWaqfTypeMap, type MushafLine } from "@/lib/db";
import { arNum, hizbLabel } from "@/lib/quran-text";

const PAGES = 604;

export function generateStaticParams() {
  return Array.from({ length: PAGES }, (_, i) => ({ page: String(i + 1) }));
}

async function load(params: PageProps<"/page/[page]">["params"]) {
  const { page } = await params;
  const n = Number(page);
  if (!/^\d+$/.test(page) || n < 1 || n > PAGES) notFound();
  return n;
}

export async function generateMetadata({ params }: PageProps<"/page/[page]">): Promise<Metadata> {
  return { title: `الصفحة ${arNum(await load(params))}` };
}

/**
 * A page of the Madinah mushaf (1421H print) line for line: 15 lines (8 on the first two pages),
 * each justified to the page width, with surah names and basmalas on their own lines.
 */
export default async function MushafPage({ params }: PageProps<"/page/[page]">) {
  const page = await load(params);
  const ayahs = new Map(getAyahsOfPage(page).map((a) => [a.id, a]));
  const lines = getMushafLines(page);
  const surahs = getSurahs();
  const waqfTypes = getWaqfTypeMap();

  const first = ayahs.values().next().value!;
  const pageSurahs = [...new Set(lines.filter((l) => l.kind === "text").map((l) => l.surah))];
  const prev = page > 1 ? `/page/${page - 1}` : undefined;
  const next = page < PAGES ? `/page/${page + 1}` : undefined;
  const label = `الصفحة ${arNum(page)} · سورة ${surahs[first.surah - 1].name_ar}`;

  const textOf = (l: MushafLine) => {
    const parts = [];
    for (let id = l.first_ayah!; id <= l.last_ayah!; id++) {
      const a = ayahs.get(id)!;
      parts.push(
        <Fragment key={id}>
          <AyahText
            text={a.text_uthmani}
            number={a.ayah}
            waqfTypes={waqfTypes}
            href={`/surah/${a.surah}/${a.ayah}`}
            from={id === l.first_ayah ? l.first_word! : 0}
            to={id === l.last_ayah ? l.last_word! : Infinity}
          />{" "}
        </Fragment>,
      );
    }
    return parts;
  };

  const pager = (where: "top" | "bottom") => (
    <nav
      className={`mushaf-pager mushaf-width flex items-center justify-between gap-2 text-sm ${where === "bottom" ? "mushaf-pager-bottom" : ""}`}
      aria-label="تصفح الصفحات"
    >
      {prev ? (
        <Link href={prev} className="pager-btn" rel="prev">
          <span aria-hidden>→</span> السابقة
        </Link>
      ) : (
        <span className="pager-btn invisible" aria-hidden />
      )}
      <span className="text-muted tabular-nums">
        {arNum(page)} / {arNum(PAGES)}
      </span>
      {next ? (
        <Link href={next} className="pager-btn" rel="next">
          التالية <span aria-hidden>←</span>
        </Link>
      ) : (
        <span className="pager-btn invisible" aria-hidden />
      )}
    </nav>
  );

  return (
    <article className="space-y-3">
      <PageKeys prev={prev} next={next} />
      <MushafFit page={page} />
      <TrackReading href={`/page/${page}`} label={label} />

      <header className="mushaf-width flex flex-wrap justify-between gap-x-4 text-sm text-muted">
        <span>{pageSurahs.map((s) => `سورة ${surahs[s - 1].name_ar}`).join(" · ")}</span>
        <span>
          الجزء {arNum(first.juz)} · {hizbLabel(first.hizb_quarter)}
        </span>
      </header>

      {pager("top")}

      <div className="mushaf-frame mushaf-width">
        <div className={`mushaf-page${page <= 2 ? " mushaf-opening" : ""}`} data-page={page}>
          {lines.map((l) => {
            const s = surahs[l.surah - 1];
            if (l.kind === "surah_name") {
              return (
                <div key={l.line} className="mushaf-surah-name">
                  <SurahBanner surah={s} variant="line" />
                </div>
              );
            }
            if (l.kind === "basmala") {
              return (
                <p key={l.line} className="mushaf-line mushaf-centered quran">
                  {s.basmala}
                </p>
              );
            }
            return (
              <p key={l.line} className={`mushaf-line${l.centered ? " mushaf-centered" : ""}`}>
                {textOf(l)}
              </p>
            );
          })}
        </div>
        <p className="mushaf-folio" aria-hidden>
          {arNum(page)}
        </p>
      </div>

      {pager("bottom")}
      <p className="text-center text-xs text-muted">
        اضغط على رقم الآية لعرض تفسيرها ·{" "}
        <span className="hidden sm:inline">استخدم الأسهم ← → للتنقل بين الصفحات</span>
        <span className="sm:hidden">اسحب الصفحة يمينًا أو يسارًا لتقليبها</span>
      </p>
    </article>
  );
}
