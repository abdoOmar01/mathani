"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { BookmarkButton, AyahActionButtons } from "@/components/AyahActionButtons";
import { QuranWord } from "@/components/AyahText";
import { GharibData } from "@/components/GharibData";
import { WirdDone } from "@/components/Khatma";
import { MushafFit } from "@/components/MushafFit";
import { OpeningFrame } from "@/components/OpeningFrame";
import { PageTurn, onReturn } from "@/components/PageTurn";
import { TrackReading, TrackVisibleAyahs } from "@/components/ReadingProgress";
import { RiwayaSwitch } from "@/components/RiwayaRedirect";
import { ReaderPlace } from "@/components/ReaderPlace";
import { ScrollToHash } from "@/components/ScrollToHash";
import { SurahBanner } from "@/components/SurahBanner";
import { ViewToggle } from "@/components/ViewToggle";
import {
  load,
  partLabel,
  peek,
  qiraatFile,
  riwayaHref,
  riwayaNavFile,
  riwayaPageFile,
  type DataMeta,
  type QiraatData,
  type RiwayaNav,
  type RiwayaPage,
  type RiwayaPageWord,
} from "@/lib/ayah-data";
import type { Surah } from "@/lib/db";
import { markPopupClosed, placePopover } from "@/lib/popover";
import { RIWAYAT } from "@/lib/prefs";
import { arNum, ayahAnchor, ayahInfoHref, revelationLabel, surahAnchor } from "@/lib/quran-text";
import { hasAudio, playKey } from "@/lib/reciters";

const PAGES = 604;
const META = "/data/meta.json";

const riwayaLabel = (key: string) => RIWAYAT.find((r) => r.id === key)?.label ?? key;
const isRiwaya = (key: string) => key !== "hafs" && RIWAYAT.some((r) => r.id === key);

/** Riwayat that could once be read here, and may be in bookmarks and links still. */
const REMOVED = ["bazzi", "qunbul", "susi", "shubah"];

interface Loaded {
  key: string; // "warsh:50"
  page: RiwayaPage;
  nav: RiwayaNav;
  meta: DataMeta;
}

/**
 * Another riwaya's own printed mushaf, page by page: /riwaya/?r=warsh&p=50. One static page for
 * every riwaya and page, which reads them from the URL and loads the page's small file
 * (/data/riwaya/<r>/page/<n>.json, see src/lib/ayah-data.ts), instead of 3 × 604 prerendered pages.
 * It is the same reader as Hafs's (/page/N): the page and ayahs views, page turns, the ayah menu,
 * bookmarks, the reading position and the غريب words; with the reading setting on a riwaya, every
 * mushaf link opens here (RiwayaRedirect).
 *
 * A page whose files are loaded already (the pages either side, preloaded; a page RiwayaRedirect
 * prepared before switching riwaya) is drawn in the first render, with no loading state: a page
 * turn only changes the URL (PageTurn's `shallow`) and the new page is there at once.
 */
export function RiwayaReader() {
  const params = useSearchParams();
  const riwaya = params.get("r") ?? "";
  const n = Number(params.get("p") ?? "1");
  const valid = isRiwaya(riwaya) && Number.isInteger(n) && n >= 1 && n <= PAGES;
  const key = `${riwaya}:${n}`;
  const [shown, setShown] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // The page at once, if its files are here already.
  const ready = valid ? peekPage(riwaya, n) : null;

  useEffect(() => {
    if (!valid) return;
    let live = true;
    Promise.all([load<RiwayaPage>(riwayaPageFile(riwaya, n)), load<RiwayaNav>(riwayaNavFile(riwaya)), load<DataMeta>(META)]).then(([page, nav, meta]) => {
      if (!live) return;
      if (page.ok && nav.ok && meta.ok) {
        setShown((s) => (s?.key === key ? s : { key, page: page.data, nav: nav.data, meta: meta.data }));
        setFailed(null);
      } else setFailed(key);
    });
    // The pages either side, and the one after next (reading on), so that turning to them is instant.
    const preload = () => {
      if (n < PAGES) void load(riwayaPageFile(riwaya, n + 1));
      if (n > 1) void load(riwayaPageFile(riwaya, n - 1));
      if (n + 1 < PAGES) void load(riwayaPageFile(riwaya, n + 2));
    };
    preload();
    const stop = onReturn(preload); // load() starts again only what failed
    return () => {
      live = false;
      stop();
    };
  }, [riwaya, n, valid, key]);

  if (!valid) {
    // A place saved while the app offered more riwayat (البزي، قنبل، السوسي، شعبة).
    if (REMOVED.includes(riwaya) && Number.isInteger(n) && n >= 1 && n <= PAGES) {
      return (
        <div className="mx-auto max-w-prose space-y-3 py-10 text-center">
          <p>لم يعد مصحف هذه الرواية في التطبيق.</p>
          <Link href={`/page/${n}`} replace className="text-accent underline">
            افتح الصفحة {arNum(n)} في مصحفك
          </Link>
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-prose space-y-3 py-10 text-center">
        <p>لم نجد هذه الصفحة.</p>
        <Link href="/qiraat/" className="text-accent underline">
          القراءات والروايات
        </Link>
      </div>
    );
  }
  if (failed === key) {
    return (
      <div className="mx-auto max-w-prose space-y-3 py-10 text-center">
        <p>تعذّر تحميل الصفحة. تحقّق من الاتصال ثم أعد المحاولة.</p>
        <button type="button" onClick={() => location.reload()} className="text-accent underline">
          إعادة المحاولة
        </button>
      </div>
    );
  }
  // Until the new page has loaded, the one before stays (a page turn shows it until then).
  const data = ready ?? shown;
  if (!data || !data.key.startsWith(`${riwaya}:`)) return <RiwayaSkeleton />;
  return <RiwayaPageView data={data} />;
}

/** A riwaya's page, if load() has brought in its files already. */
function peekPage(riwaya: string, n: number): Loaded | null {
  const page = peek<RiwayaPage>(riwayaPageFile(riwaya, n));
  const nav = peek<RiwayaNav>(riwayaNavFile(riwaya));
  const meta = peek<DataMeta>(META);
  return page && nav && meta ? { key: `${riwaya}:${n}`, page, nav, meta } : null;
}

export function RiwayaSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true">
      <div className="mushaf-width h-10 rounded-xl bg-surface" />
      <div className="mushaf-frame mushaf-width" style={{ minHeight: "70vh" }} />
    </div>
  );
}

/** A riwaya's surah for SurahBanner: its name and place from meta.json, its ayah count its own. */
function bannerSurah(meta: DataMeta, nav: RiwayaNav, s: number): Surah {
  const m = meta.surahs[s - 1];
  return {
    id: s,
    name_ar: m.name,
    name_translit: m.translit,
    name_en: m.en,
    revelation_type: m.meccan ? "Meccan" : "Medinan",
    revelation_order: m.order,
    ayah_count: nav.ayahs[s - 1],
    rukus: 0,
    basmala: null,
  };
}

/** An ayah of the riwaya's own count on the page: its words (indexes in page.words). */
interface OwnAyah {
  surah: number;
  ayah: number; // 0: al-Fatiha's unnumbered basmala
  words: number[];
  hafsIds: number[];
}

function RiwayaPageView({ data }: { data: Loaded }) {
  const { page, nav, meta } = data;
  const { riwaya: r, page: n, words } = page;
  const name = riwayaLabel(r);
  const short = name.split(" عن ")[0];
  const surahName = (s: number) => meta.surahs[s - 1].name;
  const prev = n > 1 ? riwayaHref(r, n - 1) : undefined;
  const next = n < PAGES ? riwayaHref(r, n + 1) : undefined;
  const pageSurahs = [...new Set(words.map((w) => w[1]))];
  const label = `${short} · الصفحة ${arNum(n)} · سورة ${surahName(pageSurahs[0])}`;
  const font = `riwaya:${r}`;
  const playSurah = (s: number) => (hasAudio(r) ? playKey(r, s, 1) : undefined);

  // A page turn only changes the URL (PageTurn's `shallow`): open the new page from its top, as a
  // navigation would, unless the URL names a place on it (ScrollToHash).
  const turned = useRef(false);
  useLayoutEffect(() => {
    if (turned.current && !location.hash) window.scrollTo({ top: 0 });
    turned.current = true;
  }, [r, n]);

  // Whether the page's top is a surah's beginning. An ayah may go on from the page before, so it is the
  // surah's first word that tells, or the line of its name or basmala.
  const [, , , , , hafsAyah, hafsWord] = words[0];
  const opens = page.lines[0][0] !== "text" || (hafsAyah === 1 && hafsWord === 0);

  // The page's ayahs in the riwaya's own count.
  const ayahs: OwnAyah[] = [];
  words.forEach((w, i) => {
    const last = ayahs.at(-1);
    if (last && last.surah === w[1] && last.ayah === w[2]) {
      last.words.push(i);
      if (!last.hafsIds.includes(w[4])) last.hafsIds.push(w[4]);
    } else ayahs.push({ surah: w[1], ayah: w[2], words: [i], hafsIds: [w[4]] });
  });
  const textId = (a: { surah: number; ayah: number }) => `rt-${a.surah}-${a.ayah}`;

  /** The sign at the end of an ayah: its number; a tap opens the ayah menu (AyahMenu). */
  const ayahEnd = (w: RiwayaPageWord) => {
    const [, s, a, end, , hafsAyah] = w;
    const anchor = ayahAnchor(s, a);
    const ayahLabel = `سورة ${surahName(s)} · الآية ${arNum(end)} برواية ${short}`;
    return (
      <Link
        href={ayahInfoHref(s, hafsAyah)}
        className="ayah-end hover:opacity-70"
        data-n={arNum(end)}
        data-ayah-menu=""
        data-hafs={`${s}:${hafsAyah}`}
        data-play={hasAudio(r) ? playKey(r, s, a) : undefined}
        data-name={surahName(s)}
        data-menu-label={ayahLabel}
        data-target={textId({ surah: s, ayah: a })}
        data-ref={`${surahName(s)}: ${arNum(end)}`}
        data-bm-key={`${r}:${s}:${a}`}
        data-bm-href={riwayaHref(r, n, anchor)}
        aria-haspopup="dialog"
        aria-label={`الآية ${end} برواية ${short}: التفسير والحفظ والنسخ`}
      />
    );
  };

  /** Words first–last, grouped by ayah so each part carries its ayah's anchor (ScrollToHash). */
  const textOf = (first: number, last: number, withEnds: boolean) => {
    const parts: ReactNode[] = [];
    let group: ReactNode[] = [];
    for (let i = first; i <= last; i++) {
      const w = words[i];
      group.push(<RiwayaWord key={i} w={w} i={i} />);
      const closes = i === last || words[i + 1][2] !== w[2] || words[i + 1][1] !== w[1];
      if (w[3] && withEnds) group.push(<Fragment key={`e${i}`}> {ayahEnd(w)}</Fragment>);
      if (!closes) group.push(" ");
      if (closes) {
        parts.push(
          <span key={i} data-anchor={w[2] ? ayahAnchor(w[1], w[2]) : undefined}>
            {group}
          </span>,
          i === last ? null : " ",
        );
        group = [];
      }
    }
    return parts;
  };

  const pageLines = (
    <div className={`mushaf-page${n <= 2 ? " mushaf-opening" : ""}`} data-page={n}>
      {page.lines.map((l, li) => {
        if (l[0] === "name") {
          return (
            <div key={li} className="mushaf-surah-name" data-anchor={surahAnchor(l[1])}>
              <SurahBanner surah={bannerSurah(meta, nav, l[1])} variant="line" play={playSurah(l[1])} />
            </div>
          );
        }
        if (l[0] === "basmala") {
          return (
            <p key={li} className="mushaf-line mushaf-centered">
              {page.basmala}
            </p>
          );
        }
        const lastWord = words[l[2]];
        // A surah's last line, or the opening pages' last, is centred when short, as printed.
        const endsSurah = (lastWord[3] > 0 && lastWord[3] === nav.ayahs[lastWord[1] - 1]) || (n <= 2 && li === page.lines.length - 1);
        return (
          <p key={li} className="mushaf-line" data-last-of-surah={endsSurah ? "" : undefined}>
            {textOf(l[1], l[2], true)}
          </p>
        );
      })}
    </div>
  );

  // The ayahs view, grouped by surah.
  const groups: { surah: number; ayahs: OwnAyah[] }[] = [];
  for (const a of ayahs) {
    const last = groups.at(-1);
    if (last?.surah === a.surah) last.ayahs.push(a);
    else groups.push({ surah: a.surah, ayahs: [a] });
  }

  return (
    <article className="space-y-3" data-reader={r}>
      <MushafFit page={n} font={font} />
      <PageTurn prev={prev} next={next} shallow />
      <ScrollToHash key={`h${n}`} />
      <ReaderPlace riwaya={r} page={n} first={[words[0][1], words[0][2]]} last={[words.at(-1)![1], words.at(-1)![2]]} opens={opens ? surahName(words[0][1]) : undefined} />
      <TrackReading href={riwayaHref(r, n)} label={label} />
      <GharibData key={`g${r}${n}`} data={page.gharib} />
      <TrackVisibleAyahs key={`v${r}${n}`} />
      <RiwayaSwitch riwaya={r} page={page} />
      <WordPopup words={words} />

      <div className="reader-topbar space-y-3">
        <header className="mushaf-width flex items-center justify-between gap-3 text-sm text-muted">
          <div className="min-w-0">
            <p className="truncate">
              {pageSurahs.map((s, i) => (
                <Fragment key={s}>
                  {i > 0 && " · "}
                  <Link href={riwayaHref(r, nav.surahs[s - 1], surahAnchor(s))} className="hover:text-accent">
                    سورة {surahName(s)}
                  </Link>
                </Fragment>
              ))}
            </p>
            <p className="truncate">
              الجزء {arNum(page.juz)} · {partLabel(page.part, page.parts, arNum)} ·{" "}
              <Link href="/qiraat/" className="text-gold hover:underline">
                برواية {name}
              </Link>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <BookmarkButton
              place={{ key: `${r}:p${n}`, label, href: riwayaHref(r, n) }}
              className="page-bookmark flex items-center gap-1 rounded-xl border border-border bg-surface px-2.5 py-1.5 text-sm text-muted hover:text-foreground"
            />
            <ViewToggle />
          </div>
        </header>
        <p className="reader-tip text-center text-xs text-muted">
          اضغط على الصفحة لإخفاء الأدوات أو إظهارها · اسحب يمينًا أو يسارًا لتقليب الصفحات
        </p>
        <Pager riwaya={r} page={n} prev={prev} next={next} />
      </div>

      <div className="view-page turn-page mushaf-frame mushaf-width riwaya-mushaf" data-r={r}>
        {n <= 2 ? <OpeningFrame page={n}>{pageLines}</OpeningFrame> : pageLines}
        <p className="mushaf-folio" aria-hidden>
          {arNum(n)}
        </p>
      </div>

      <div className="view-ayahs turn-page space-y-6">
        {groups.map((g) => {
          // The surah opens on this page when its name is one of the page's lines.
          const opening = page.lines.some((l) => l[0] === "name" && l[1] === g.surah);
          const s = meta.surahs[g.surah - 1];
          return (
            <section key={g.surah} className="space-y-4">
              {opening && (
                <header id={surahAnchor(g.surah)} data-anchor={surahAnchor(g.surah)} className="space-y-2 text-center scroll-mt-16">
                  <SurahBanner surah={bannerSurah(meta, nav, g.surah)} variant="heading" play={playSurah(g.surah)} />
                  <p className="text-sm text-muted">
                    {revelationLabel(s.meccan ? "Meccan" : "Medinan")} · آياتها {arNum(nav.ayahs[g.surah - 1])} برواية {short}
                  </p>
                  {g.surah !== 1 && g.surah !== 9 && (
                    <p className="q-basmala riwaya-text pt-2" data-r={r}>
                      {page.basmala}
                    </p>
                  )}
                </header>
              )}
              <ol className="divide-y divide-border rounded-2xl border border-border bg-surface">
                {g.ayahs.map((a) => (
                  <AyahRow key={`${a.surah}:${a.ayah}`} a={a} page={page} short={short} name={name} surahName={surahName(a.surah)} textId={textId(a)}>
                    {textOf(a.words[0], a.words.at(-1)!, false)}
                  </AyahRow>
                ))}
              </ol>
            </section>
          );
        })}
      </div>

      <WirdDone page={n} />
      <Pager riwaya={r} page={n} prev={prev} next={next} bottom />
      <p className="reader-hint text-center text-xs text-muted">
        <span className="view-page">الكلمات المسطَّرة تخالف فيها الروايةُ حفصًا: اضغط عليها لترى كلمة حفص وحكمها · </span>
        <span className="hidden sm:inline">استخدم الأسهم ← → للتنقل بين الصفحات</span>
        <span className="sm:hidden">اسحب الصفحة يمينًا أو يسارًا لتقليبها</span>
      </p>
    </article>
  );
}

/** One word: its division sign, the underline of a word read differently, its غريب entries and similar places. */
function RiwayaWord({ w, i }: { w: RiwayaPageWord; i: number }) {
  const [text, , , , , , , , kind, , division, gharib, mutashabih] = w;
  let word: ReactNode = text;
  if (kind) {
    word = (
      <span className="rw-diff" data-kind={kind === 1 ? "farsh" : "usul"} data-at={i} role="button" tabIndex={0}>
        {word}
      </span>
    );
  }
  if (gharib) {
    word = (
      <span className="gh" data-gh={gharib}>
        {word}
      </span>
    );
  }
  if (mutashabih) {
    word = (
      <span className="mt" data-mt={mutashabih}>
        {word}
      </span>
    );
  }
  return (
    <>
      {division > 0 && (
        <span className="text-gold" title={division === 3 ? "بداية جزء" : division === 2 ? "بداية حزب" : "بداية جزء من الحزب"}>
          ۞{" "}
        </span>
      )}
      {word}
    </>
  );
}

/** A row of the ayahs view: an ayah in the riwaya's count, with the Hafs ayahs it is. */
function AyahRow({
  a,
  page,
  short,
  name,
  surahName,
  textId,
  children,
}: {
  a: OwnAyah;
  page: RiwayaPage;
  short: string;
  name: string;
  surahName: string;
  textId: string;
  children: ReactNode;
}) {
  const r = page.riwaya;
  const anchor = ayahAnchor(a.surah, a.ayah);
  const lastWord = page.words[a.words.at(-1)!];
  const label = a.ayah ? `${short} · سورة ${surahName} · الآية ${arNum(a.ayah)}` : `${short} · سورة ${surahName} · البسملة`;
  const hafsAyahs = a.hafsIds.map((id) => [id, page.words.find((w) => w[4] === id)![5]] as const);
  const marks = a.hafsIds.map((id) => page.hafs[id]).filter(Boolean);
  const any = (k: 1 | 2 | 3) => marks.some((m) => m[k] > 0);
  const first = hafsAyahs[0][1];
  const MARK = "rounded-full border border-accent/40 px-2.5 py-0.5 text-accent hover:bg-accent-soft";
  return (
    <li id={anchor} data-anchor={anchor} className="ayah-row px-4 sm:px-6 py-4 scroll-mt-16" data-read-href={riwayaHref(r, page.page, anchor)} data-read-label={label}>
      <p className="q-row">
        <span id={textId} className="riwaya-text" data-r={r} data-name={name} lang="ar">
          {children}
          {lastWord[3] > 0 && (
            <>
              {" "}
              <span className="ayah-end" data-n={arNum(lastWord[3])} role="img" aria-label={`الآية ${arNum(lastWord[3])}`} />
            </>
          )}
        </span>
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted">
        {hafsAyahs.map(([id, h]) => (
          <Link key={id} href={ayahInfoHref(a.surah, h)} className="rounded-full bg-accent-soft text-accent px-3 py-1 font-bold hover:underline">
            التفسير وعلوم الآية {arNum(a.surah)}:{arNum(h)}
            {hafsAyahs.length > 1 || h !== a.ayah ? " (بعدّ حفص)" : ""}
          </Link>
        ))}
        {a.ayah > 0 && (
          <AyahActionButtons
            target={textId}
            refLabel={`${surahName}: ${arNum(a.ayah)}`}
            href={ayahInfoHref(a.surah, first)}
            bookmark={{ key: `${r}:${a.surah}:${a.ayah}`, label, href: riwayaHref(r, page.page, anchor) }}
            play={hasAudio(r) ? playKey(r, a.surah, a.ayah) : undefined}
          />
        )}
        {any(1) && (
          <Link href={`${ayahInfoHref(a.surah, first)}#asbab`} className={MARK}>
            سبب النزول
          </Link>
        )}
        {any(2) && (
          <Link href={`${ayahInfoHref(a.surah, first)}#naskh`} className={MARK}>
            الناسخ والمنسوخ
          </Link>
        )}
        {any(3) && (
          <Link
            href={`${ayahInfoHref(a.surah, first)}#qiraat`}
            className="rounded-full border border-gold/40 px-2.5 py-0.5 text-gold hover:bg-gold/10"
            title="في هذه الآية كلمات قرأها القراء العشرة بأكثر من وجه"
          >
            القراءات
          </Link>
        )}
      </div>
    </li>
  );
}

function Pager({ riwaya, page, prev, next, bottom }: { riwaya: string; page: number; prev?: string; next?: string; bottom?: boolean }) {
  return (
    <nav className={`mushaf-pager mushaf-width flex items-center justify-between gap-2 text-sm ${bottom ? "pager-bottom" : ""}`} aria-label="تصفح الصفحات">
      {prev ? (
        <Link href={prev} className="pager-btn" rel="prev">
          <span aria-hidden>→</span> السابقة
        </Link>
      ) : (
        <span className="pager-btn invisible" aria-hidden />
      )}
      <span className="text-muted tabular-nums" title={riwayaLabel(riwaya)}>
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
}

interface OpenWord {
  w: RiwayaPageWord;
  anchor: DOMRect;
  keyboard: boolean;
}

/**
 * A tap (or Enter) on a word read differently from Hafs (.rw-diff) opens a small popup by it: the
 * Hafs words in its place, whether the difference is of farsh or usul, what «البدور الزاهرة» says
 * of those words, and a link to the ayah's qira'at.
 */
function WordPopup({ words }: { words: RiwayaPageWord[] }) {
  const [open, setOpen] = useState<OpenWord | null>(null);
  const [rulings, setRulings] = useState<{ key: string; texts: string[] } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const show = (el: HTMLElement, keyboard: boolean) => {
      const w = words[Number(el.dataset.at)];
      if (w) setOpen({ w, anchor: el.getBoundingClientRect(), keyboard });
    };
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element).closest?.<HTMLElement>(".riwaya-mushaf .rw-diff[data-at], .view-ayahs .rw-diff[data-at]");
      if (!el || (e.target as Element).closest("a")) return;
      show(el, false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const el = (e.target as Element).closest?.<HTMLElement>(".rw-diff[data-at]");
      if (!el) return;
      e.preventDefault();
      show(el, true);
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [words]);

  // What the book says of the word: its items on the Hafs words it covers.
  const w = open?.w;
  const wordKey = w ? `${w[1]}:${w[5]}:${w[6]}:${w[7]}` : "";
  useEffect(() => {
    if (!w) return;
    let live = true;
    const [, surah, , , , hafsAyah, from, to] = w;
    load<QiraatData>(qiraatFile(surah)).then((res) => {
      if (!live) return;
      const items = res.ok ? res.data.items.filter(([a, f, t]) => a === hafsAyah && from >= 0 && f <= to && from <= t) : [];
      setRulings({ key: wordKey, texts: items.map(([, , , head, text]) => `«${head}» ${text}`) });
    });
    return () => {
      live = false;
    };
    // wordKey stands for w
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wordKey]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!open || !el) return;
    if (!el.matches(":popover-open")) el.showPopover();
    placePopover(el, open.anchor);
    if (open.keyboard) el.querySelector<HTMLElement>("a")?.focus();
    const close = () => el.hidePopover();
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close);
      window.removeEventListener("resize", close);
    };
  }, [open, rulings]);

  if (!open || !w) return null;
  const [text, surah, , , , hafsAyah, , , kind, hafs] = w;
  const texts = rulings?.key === wordKey ? rulings.texts : null;
  return (
    <div
      ref={box}
      popover="auto"
      role="dialog"
      aria-label={`الكلمة ${text}`}
      className="ayah-menu rw-popup"
      onBeforeToggle={(e) => {
        if (e.newState === "closed") markPopupClosed();
      }}
      onToggle={(e) => {
        if (e.newState === "closed") setOpen(null);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget || (e.target as Element).closest("a")) box.current?.hidePopover();
      }}
    >
      <div className="ayah-menu-body max-w-80 space-y-2 text-sm">
        <p className="text-xs text-muted">{kind === 1 ? "من فرش الحروف" : "من الأصول"}</p>
        <p>
          {hafs ? (
            <>
              حفص: <span className="quran text-lg"><QuranWord text={hafs} /></span>
            </>
          ) : (
            "ليست في رواية حفص"
          )}
        </p>
        {texts === null ? (
          <p className="text-xs text-muted">جارٍ التحميل…</p>
        ) : texts.length ? (
          texts.slice(0, 2).map((t, i) => (
            <p key={i} className="text-xs leading-relaxed">
              {t.length > 280 ? `${t.slice(0, 280)}…` : t}
            </p>
          ))
        ) : null}
        <Link href={`${ayahInfoHref(surah, hafsAyah)}#qiraat`} className="block text-xs font-bold text-accent hover:underline">
          القراءات في الآية {arNum(surah)}:{arNum(hafsAyah)}
        </Link>
      </div>
    </div>
  );
}
