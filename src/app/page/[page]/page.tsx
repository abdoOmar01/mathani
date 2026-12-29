import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { notFound } from "next/navigation";
import { BookmarkButton } from "@/components/AyahActionButtons";
import { AyahList } from "@/components/AyahList";
import { AyahText } from "@/components/AyahText";
import { GharibData } from "@/components/GharibData";
import { WirdDone } from "@/components/Khatma";
import { MushafFit } from "@/components/MushafFit";
import { OpeningFrame } from "@/components/OpeningFrame";
import { PageTurn } from "@/components/PageTurn";
import { ReaderPlace } from "@/components/ReaderPlace";
import { ScrollToHash } from "@/components/ScrollToHash";
import { SurahBanner } from "@/components/SurahBanner";
import { TrackReading, TrackVisibleAyahs } from "@/components/ReadingProgress";
import { ViewToggle } from "@/components/ViewToggle";
import {
  getAyahsOfPage,
  getGharibOfPage,
  getMutashabihOfPage,
  getNuzulMarksOfPage,
  getQiraatMarksOfPage,
  getMushafLines,
  getSurahStartPages,
  getSurahs,
  getTajweedOfPage,
  getWaqfTypeMap,
  type Ayah,
  type MushafLine,
} from "@/lib/db";
import {
  arNum,
  ayahAnchor,
  ayahInfoHref,
  hizbLabel,
  revelationLabel,
  surahAnchor,
  surahHref,
  tajweedRuns,
  tokenize,
} from "@/lib/quran-text";
import { gharibKey, gharibWordKeys, type GharibPopupData } from "@/lib/gharib";
import { mutashabihWordKeys } from "@/lib/mutashabih";
import { playKey } from "@/lib/reciters";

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
 * The reader: one page of the Madinah mushaf (1421H print), in one of two views the reader
 * switches between (html[data-view], see ViewToggle):
 * - page: line for line, 15 lines (8 on the first two pages), each justified to the page width,
 *   with surah names and basmalas on their own lines;
 * - ayahs: the page's ayahs one per row, with links to each ayah's tafsir.
 * Both are in the HTML, so switching is instant and works offline. Turning to the next or previous
 * page slides the page (.turn-page, see PageTurn); everything around it stays in place.
 */
export default async function ReaderPage({ params }: PageProps<"/page/[page]">) {
  const page = await load(params);
  const pageAyahs = getAyahsOfPage(page);
  const ayahs = new Map(pageAyahs.map((a) => [a.id, a]));
  const lines = getMushafLines(page);
  const surahs = getSurahs();
  const starts = getSurahStartPages();
  const waqfTypes = getWaqfTypeMap();
  const wordsOf = (id: number) => tokenize(ayahs.get(id)!.text_uthmani).flatMap((t) => (t.kind === "word" ? [t.text] : []));
  // Coloured only when the reader turns it on (Settings.tajweed).
  const tajweed = new Map([...getTajweedOfPage(page)].map(([id, places]) => [id, tajweedRuns(places, wordsOf(id))]));
  // Underlined, with a popup meaning, only when the reader turns it on (Settings.gharib).
  const gharibData: GharibPopupData = {};
  const gharibEntries = new Map<number, { key: string; from: number; to: number }[]>();
  for (const g of getGharibOfPage(page)) {
    const key = gharibKey(g.surah, g.ayah, g.seq);
    gharibData[key] = [wordsOf(g.ayah_id).slice(g.word_from, g.word_to + 1).join(" "), g.meaning];
    gharibEntries.set(g.ayah_id, [...(gharibEntries.get(g.ayah_id) ?? []), { key, from: g.word_from, to: g.word_to }]);
  }
  const gharib = new Map([...gharibEntries].map(([id, entries]) => [id, gharibWordKeys(entries)]));
  // The same for the spans other ayahs share (Settings.mutashabih).
  const mutashabih = new Map([...getMutashabihOfPage(page)].map(([id, spans]) => [id, mutashabihWordKeys(spans)]));

  // The ayahs view, grouped by surah.
  const groups: { surah: number; ayahs: Ayah[] }[] = [];
  for (const a of pageAyahs) {
    const last = groups.at(-1);
    if (last?.surah === a.surah) last.ayahs.push(a);
    else groups.push({ surah: a.surah, ayahs: [a] });
  }

  const first = pageAyahs[0];
  const last = pageAyahs.at(-1)!;
  const pageSurahs = [...new Set(lines.filter((l) => l.kind === "text").map((l) => l.surah))];
  const prev = page > 1 ? `/page/${page - 1}` : undefined;
  const next = page < PAGES ? `/page/${page + 1}` : undefined;
  const ahead = page + 1 < PAGES ? `/page/${page + 2}` : undefined;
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
            href={ayahInfoHref(a.surah, a.ayah)}
            anchor={ayahAnchor(a.surah, a.ayah)}
            menu={{ id, surahName: surahs[a.surah - 1].name_ar }}
            tajweed={tajweed.get(id)}
            gharib={gharib.get(id)}
            mutashabih={mutashabih.get(id)}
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
      className={`mushaf-pager mushaf-width flex items-center justify-between gap-2 text-sm ${where === "bottom" ? "pager-bottom" : ""}`}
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

  // The page's lines; pages 1–2 are set in their decorated frame, as in print.
  const pageLines = (
    <div className={`mushaf-page${page <= 2 ? " mushaf-opening" : ""}`} data-page={page}>
      {lines.map((l) => {
        const s = surahs[l.surah - 1];
        if (l.kind === "surah_name") {
          return (
            <div key={l.line} className="mushaf-surah-name" data-anchor={surahAnchor(l.surah)}>
              <SurahBanner surah={s} variant="line" play={playKey("hafs", s.id, 1)} />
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
  );

  return (
    <article className="hafs-reader space-y-3" data-reader="hafs">
      <h1 className="sr-only">{label}</h1>
      <MushafFit page={page} />
      <PageTurn prev={prev} next={next} ahead={ahead} />
      <ScrollToHash />
      <ReaderPlace riwaya="hafs" page={page} first={[first.surah, first.ayah]} last={[last.surah, last.ayah]} opens={first.ayah === 1 ? surahs[first.surah - 1].name_ar : undefined} />
      <TrackReading href={`/page/${page}`} label={label} />
      <GharibData data={gharibData} />
      <TrackVisibleAyahs />

      {/* The page's bars: on phones, in the page view, hidden until the page is tapped (ReaderChrome). */}
      <div className="reader-topbar space-y-3">
        <header className="mushaf-width flex items-center justify-between gap-3 text-sm text-muted">
          {/* One line each, so the page below never moves when a page has more surahs. */}
          <div className="min-w-0">
            <p className="truncate">
              {pageSurahs.map((s, i) => (
                <Fragment key={s}>
                  {i > 0 && " · "}
                  <Link href={surahHref(s, starts[s - 1])} className="hover:text-accent">
                    سورة {surahs[s - 1].name_ar}
                  </Link>
                </Fragment>
              ))}
            </p>
            <p className="truncate">
              الجزء {arNum(first.juz)} · {hizbLabel(first.hizb_quarter)}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <BookmarkButton
              place={{ key: `p${page}`, label, href: `/page/${page}` }}
              className="page-bookmark flex items-center gap-1 rounded-xl border border-border bg-surface px-2.5 py-1.5 text-sm text-muted hover:text-foreground"
            />
            <ViewToggle />
          </div>
        </header>
        <p className="reader-tip text-center text-xs text-muted">
          اضغط على الصفحة لإخفاء الأدوات أو إظهارها · اسحب يمينًا أو يسارًا لتقليب الصفحات
        </p>

        {pager("top")}
      </div>

      <div className="view-page turn-page mushaf-frame mushaf-width">
        {page <= 2 ? <OpeningFrame page={page}>{pageLines}</OpeningFrame> : pageLines}
        <p className="mushaf-folio" aria-hidden>
          {arNum(page)}
        </p>
      </div>

      <div className="view-ayahs turn-page space-y-6">
        {groups.map((g) => {
          const s = surahs[g.surah - 1];
          const opening = g.ayahs[0].ayah === 1;
          return (
            <section key={g.surah} className="space-y-4">
              {opening && (
                <header id={surahAnchor(s.id)} data-anchor={surahAnchor(s.id)} className="space-y-2 text-center scroll-mt-16">
                  <SurahBanner surah={s} variant="heading" play={playKey("hafs", s.id, 1)} />
                  <p className="text-sm text-muted">
                    {revelationLabel(s.revelation_type)} · آياتها {arNum(s.ayah_count)} · ترتيبها في النزول{" "}
                    {arNum(s.revelation_order)} · {s.name_translit} ({s.name_en})
                  </p>
                  {s.basmala && <p className="quran q-basmala pt-2">{s.basmala}</p>}
                </header>
              )}
              <AyahList ayahs={g.ayahs} waqfTypes={waqfTypes} surahNames={surahs.map((x) => x.name_ar)} tajweed={tajweed} gharib={gharib} mutashabih={mutashabih} nuzul={getNuzulMarksOfPage(page)} qiraat={getQiraatMarksOfPage(page)} />
            </section>
          );
        })}
      </div>

      <WirdDone page={page} />
      {pager("bottom")}
      <p className="reader-hint text-center text-xs text-muted">
        <span className="view-page">اضغط على رقم الآية لعرض تفسيرها أو الاستماع إليها أو حفظها أو نسخها · </span>
        <span className="hidden sm:inline">استخدم الأسهم ← → للتنقل بين الصفحات</span>
        <span className="sm:hidden">اسحب الصفحة يمينًا أو يسارًا لتقليبها</span>
      </p>
    </article>
  );
}
