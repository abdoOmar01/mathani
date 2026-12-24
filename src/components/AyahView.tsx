"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { use, useEffect, useMemo, useReducer } from "react";
import { markSaved } from "@/components/AyahActions";
import { AyahActionButtons } from "@/components/AyahActionButtons";
import { AyahNote } from "@/components/AyahNote";
import { AyahText, QuranWord } from "@/components/AyahText";
import { PageTurn } from "@/components/PageTurn";
import { TrackReading } from "@/components/ReadingProgress";
import { AyahSection, goToSection, landOnSection } from "@/components/AyahSection";
import { GharibData } from "@/components/GharibData";
import { GharibSection } from "@/components/GharibSection";
import { AsbabSection, NaskhSection } from "@/components/NuzulSections";
import { TafsirPanel } from "@/components/TafsirPanel";
import { MutashabihSection } from "@/components/MutashabihSection";
import { QiraatSection } from "@/components/QiraatSection";
import { RiwayaAyahBox } from "@/components/RiwayaText";
import { TajweedSection } from "@/components/TajweedSection";
import { chunksFor, load, surahFile, type DataMeta, type SurahData } from "@/lib/ayah-data";
import { gharibKey, gharibWordKeys, type GharibPopupData } from "@/lib/gharib";
import { arNum, ayahAnchor, ayahHref, ayahInfoHref, hizbLabel, revelationLabel, tokenize } from "@/lib/quran-text";
import { playKey } from "@/lib/reciters";

const META = "/data/meta.json";
/**
 * The jump chips under the ayah: the sections most often wanted, tafsir first. Asbab and naskh
 * show only on an ayah that has some.
 */
const JUMPS: [string, string][] = [
  ["tafsir", "التفسير"],
  ["gharib", "معاني الكلمات"],
  ["asbab", "سبب النزول"],
  ["naskh", "الناسخ والمنسوخ"],
  ["tajweed", "التجويد"],
  ["qiraat", "القراءات"],
  ["mutashabih", "المتشابه"],
  ["waqf", "الوقف"],
  ["info", "بيانات الآية"],
];
const OTHER_SCIENCES = ["الإعراب"];

// Short names of the tafsirs (sources.id, see TAFSIRS in pipeline/common.ts), for their tabs.
const TAFSIR_SHORT: Record<string, string> = {
  muyassar: "الميسر",
  saadi: "السعدي",
  "ibn-kathir": "ابن كثير",
};

/** An open book: the mushaf page. */
function BookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M12 6.5C10.5 5 8 4.5 4 4.5v14c4 0 6.5.5 8 2 1.5-1.5 4-2 8-2v-14c-4 0-6.5.5-8 2Z" strokeLinejoin="round" />
      <path d="M12 6.5v14" />
    </svg>
  );
}

/**
 * The tab's title while this ayah is shown. The page is the same for every ayah, so Next.js's
 * metadata gives it a general title, which it may write after this component has set its own:
 * the title is kept until the reader leaves.
 */
function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title;
    const keep = new MutationObserver(() => {
      if (document.title !== title) document.title = title;
    });
    keep.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => keep.disconnect();
  }, [title]);
}

/** Shown while the ayah's data loads (also the prerendered HTML of /ayah). */
export function AyahSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <p className="text-sm text-muted">جارٍ تحميل الآية…</p>
      <div className="h-48 rounded-2xl border border-border bg-surface animate-pulse" />
      <div className="h-24 rounded-2xl border border-border bg-surface animate-pulse" />
    </div>
  );
}

function Problem({ children, retry }: { children: React.ReactNode; retry?: () => void }) {
  return (
    <div className="space-y-3 py-10 text-center">
      <p>{children}</p>
      <p className="text-sm">
        {retry && (
          <button type="button" onClick={retry} className="text-accent underline me-3">
            أعد المحاولة
          </button>
        )}
        <Link href="/" className="text-accent underline">
          الصفحة الرئيسية
        </Link>
      </p>
    </div>
  );
}

/**
 * An ayah's own page (/ayah/?s=2&a=255): the ayah, its data, waqf marks, tajweed rules, the meanings
 * of its unusual words (غريب), its asbab al-nuzul and claims of naskh, and tafsir.
 * One static page for all 6236 ayahs; it reads the surah's data file (src/lib/ayah-data.ts), which
 * then serves every ayah of that surah without another download.
 */
export function AyahView() {
  const params = useSearchParams();
  const [attempt, retry] = useReducer((n: number) => n + 1, 0);
  void attempt; // a retry re-renders, and load() starts again after a failure

  const s = Number(params.get("s"));
  const a = Number(params.get("a"));
  const meta = use(load<DataMeta>(META));
  if (!meta.ok) return <Problem retry={retry}>تعذّر تحميل بيانات الآيات. تحقّق من الاتصال.</Problem>;
  const surah = meta.data.surahs[s - 1];
  if (!Number.isInteger(s) || !Number.isInteger(a) || !surah || a < 1 || a > surah.ayahs) {
    return <Problem>لا توجد آية بهذا الرقم.</Problem>;
  }
  const data = use(load<SurahData>(surahFile(s)));
  if (!data.ok) return <Problem retry={retry}>تعذّر تحميل سورة {surah.name}. تحقّق من الاتصال.</Problem>;
  // A fresh tree per ayah: its effects (highlighting, notes, page turns) start over.
  return <AyahContent key={`${s}:${a}`} meta={meta.data} data={data.data} s={s} a={a} />;
}

function AyahContent({ meta, data, s, a }: { meta: DataMeta; data: SurahData; s: number; a: number }) {
  const surah = meta.surahs[s - 1];
  const ayah = data.ayahs[a - 1];
  const waqfTypes = useMemo(() => new Map(meta.waqfTypes.map((w) => [w.code, w])), [meta]);
  const waqfByKey = useMemo(() => new Map(meta.waqfTypes.map((w) => [w.key, w])), [meta]);
  const words = tokenize(ayah.text).flatMap((t) => (t.kind === "word" ? [t.text] : []));
  // The غريب words underlined in the ayah when the reader turns it on (Settings.gharib, GharibPopup).
  const gharib = gharibWordKeys(ayah.gharib.map(([, , from, to], i) => ({ key: gharibKey(s, a, i + 1), from, to })));
  const gharibData: GharibPopupData = Object.fromEntries(
    ayah.gharib.flatMap(([, meaning, from, to], i) =>
      from < 0 ? [] : [[gharibKey(s, a, i + 1), [words.slice(from, to + 1).join(" "), meaning] as [string, string]]],
    ),
  );

  useEffect(() => {
    markSaved(); // this page's bookmark button exists only now
    // A link to a section (the reader's «سبب النزول» mark: /ayah/?s=2&a=79#asbab) opens it.
    const id = decodeURIComponent(location.hash.slice(1));
    if (id && document.getElementById(`sec-${id}`)) return landOnSection(id);
  }, []);
  useDocumentTitle(`تفسير سورة ${surah.name} الآية ${arNum(a)} | مثاني`);

  const prev = a > 1 ? { s, a: a - 1 } : s > 1 ? { s: s - 1, a: meta.surahs[s - 2].ayahs } : null;
  const next = a < surah.ayahs ? { s, a: a + 1 } : s < 114 ? { s: s + 1, a: 1 } : null;
  const prevHref = prev && ayahInfoHref(prev.s, prev.a);
  const nextHref = next && ayahInfoHref(next.s, next.a);
  const self = ayahInfoHref(s, a);
  const inReader = ayahHref(s, a, ayah.page);
  const label = `سورة ${surah.name} · الآية ${arNum(a)}`;
  const place = { key: `${s}:${a}`, label, href: inReader };
  const tabs = meta.tafsirs
    .filter((t) => chunksFor(data.tafsir[t.id], a).length)
    .map((t) => ({ ...t, short: TAFSIR_SHORT[t.id] ?? t.title }));
  const toPageLabel = `العودة إلى الصفحة ${arNum(ayah.page)} في المصحف`;
  const [asbabCount, naskhCount] = ayah.nuzul ?? [0, 0];
  const mutashabih = ayah.mutashabih ?? [0, 0];
  const jumps = JUMPS.filter(([id]) =>
    id === "asbab" ? asbabCount : id === "naskh" ? naskhCount : id === "mutashabih" ? mutashabih[0] + mutashabih[1] : 1,
  );

  // Above the ayah and, on phones, kept at the bottom of the screen while reading its tafsir. The
  // middle goes back to the ayah's page in the mushaf.
  const pager = (where: "top" | "bottom") => (
    <nav
      className={`flex items-center justify-between gap-2 text-sm ${where === "bottom" ? "pager-bottom" : ""}`}
      aria-label="تصفح الآيات"
    >
      {prevHref ? (
        <Link href={prevHref} className="pager-btn" rel="prev">
          <span aria-hidden>→</span> السابقة
          <span className="text-xs text-muted tabular-nums">
            {arNum(prev.s)}:{arNum(prev.a)}
          </span>
        </Link>
      ) : (
        <span className="pager-btn invisible" aria-hidden />
      )}
      <Link
        href={inReader}
        aria-label={toPageLabel}
        title={toPageLabel}
        className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-accent hover:bg-accent-soft"
      >
        <BookIcon />
        <span className="tabular-nums">ص {arNum(ayah.page)}</span>
      </Link>
      {nextHref ? (
        <Link href={nextHref} className="pager-btn" rel="next">
          <span className="text-xs text-muted tabular-nums">
            {arNum(next.s)}:{arNum(next.a)}
          </span>
          التالية <span aria-hidden>←</span>
        </Link>
      ) : (
        <span className="pager-btn invisible" aria-hidden />
      )}
    </nav>
  );

  const info: [string, React.ReactNode][] = [
    ["السورة", `${surah.name} (${revelationLabel(surah.meccan ? "Meccan" : "Medinan")})`],
    ["رقم الآية", `${arNum(a)} من ${arNum(surah.ayahs)}`],
    ["الجزء", arNum(ayah.juz)],
    ["الحزب", hizbLabel(ayah.quarter)],
    [
      "الصفحة",
      <Link key="p" href={inReader} className="text-accent hover:underline">
        {arNum(ayah.page)}
      </Link>,
    ],
  ];
  if (ayah.sajda) info.push(["السجدة", "في هذه الآية موضع سجدة تلاوة ۩"]);

  return (
    <article className="space-y-6">
      <PageTurn prev={prevHref ?? undefined} next={nextHref ?? undefined} />
      <TrackReading href={self} label={label} />
      <div className="flex items-center justify-between gap-3">
        <nav className="min-w-0 truncate text-sm text-muted">
          <Link href={inReader} className="hover:text-accent">
            سورة {surah.name}
          </Link>{" "}
          / الآية {arNum(a)}
        </nav>
        <Link href={inReader} className="pager-btn shrink-0 text-sm" aria-label={toPageLabel}>
          <BookIcon />
          العودة إلى الصفحة {arNum(ayah.page)}
        </Link>
      </div>
      {pager("top")}

      <div className="turn-page space-y-8">
        <section className="rounded-2xl border border-border bg-surface px-5 sm:px-8 py-6 text-center">
          <h1 className="sr-only">
            تفسير سورة {surah.name} الآية {arNum(a)}
          </h1>
          <p className="q-hero">
            <AyahText id="ayah-text" anchor={ayahAnchor(s, a)} text={ayah.text} number={a} waqfTypes={waqfTypes} wordSpans gharib={gharib} />
            <GharibData data={gharibData} />
          </p>
          <RiwayaAyahBox surah={s} ayah={a} of="ayah-text" />
          <div className="mt-3 flex justify-center gap-2 text-xs text-muted">
            <AyahActionButtons target="ayah-text" refLabel={`${surah.name}: ${arNum(a)}`} href={self} bookmark={place} play={playKey("hafs", s, a)} />
          </div>
          <nav aria-label="أقسام الصفحة" className="mt-4 flex flex-wrap justify-center gap-1.5 text-sm">
            {jumps.map(([id, title]) => (
              <button
                key={id}
                type="button"
                onClick={() => goToSection(id)}
                className="rounded-full bg-accent-soft px-3 py-1 text-accent hover:underline"
              >
                {title}
              </button>
            ))}
          </nav>
          <div className="mt-3 text-start">
            <AyahNote noteKey={place.key} href={place.href} label={place.label} />
          </div>
        </section>

        <AyahSection id="info" title="بيانات الآية">
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {info.map(([k, v]) => (
              // On phones (2 columns) a last tile left alone on its row takes the whole row.
              <div
                key={k}
                className="rounded-xl border border-border bg-surface px-3 py-2 max-sm:[&:last-child:nth-child(odd)]:col-span-2"
              >
                <dt className="text-xs text-muted">{k}</dt>
                <dd className="font-bold text-sm">{v}</dd>
              </div>
            ))}
          </dl>
        </AyahSection>

        <AyahSection id="waqf" title="الوقف والابتداء">
          {ayah.waqf.length === 0 ? (
            <p className="text-sm text-muted">
              لا توجد علامات وقف داخل هذه الآية في مصحف المدينة؛ والوقف على رأس الآية حسن.
            </p>
          ) : (
            <ul className="space-y-2">
              {ayah.waqf.map(([word, type], i) => {
                const w = waqfByKey.get(type);
                return (
                  <li key={i} className="flex gap-3 items-center rounded-xl border border-border bg-surface px-4 py-3">
                    <span className="grid place-items-center min-w-12 h-12 px-2 shrink-0 rounded-xl bg-accent-soft text-accent text-xl font-bold">
                      {w?.symbol}
                    </span>
                    <span className="text-sm">
                      {/* The space keeps «أولى» from joining the next word across the elements. */}
                      <strong>{w?.name}</strong>{" "}
                      <span className="text-muted me-2">
                        بعد كلمة{" "}
                        <span className="quran text-lg text-foreground">
                          <QuranWord text={words[word]} />
                        </span>
                      </span>
                      <span className="block text-muted">{w?.rule}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="text-xs text-muted mt-2">علامات الوقف بحسب مصحف المدينة النبوية (رواية حفص عن عاصم).</p>
        </AyahSection>

        <AyahSection id="tajweed" title="أحكام التجويد">
          <TajweedSection marks={ayah.tajweed} rules={meta.tajweedRules} words={words} target="ayah-text" />
        </AyahSection>

        <AyahSection id="qiraat" title="القراءات">
          <QiraatSection surah={s} ayah={a} words={words} meta={meta.qiraat} target="ayah-text" riwayat={meta.riwayat} />
        </AyahSection>

        <AyahSection id="mutashabih" title="المتشابه اللفظي">
          <MutashabihSection
            surah={s}
            ayah={a}
            words={words}
            counts={mutashabih}
            book={meta.mutashabihBook}
            surahs={meta.surahs}
            target="ayah-text"
          />
        </AyahSection>

        <AyahSection id="gharib" title="غريب الكلمات">
          <GharibSection entries={ayah.gharib} words={words} target="ayah-text" />
        </AyahSection>

        <AyahSection id="asbab" title="أسباب النزول">
          <AsbabSection surah={s} ayah={a} count={asbabCount} book={meta.nuzulBooks.asbab} />
        </AyahSection>

        <AyahSection id="naskh" title="الناسخ والمنسوخ">
          <NaskhSection surah={s} ayah={a} count={naskhCount} book={meta.nuzulBooks.naskh} surahs={meta.surahs} />
        </AyahSection>

        <AyahSection id="tafsir" title="التفسير">
          <div className="rounded-2xl border border-border bg-surface px-5 sm:px-6 py-5">
            <TafsirPanel tabs={tabs} surah={s} ayah={a} refs={data.tafsir} />
          </div>
        </AyahSection>

        <AyahSection id="more" title="علوم أخرى">
          <ul className="flex flex-wrap gap-2 text-sm text-muted">
            {OTHER_SCIENCES.map((x) => (
              <li key={x} className="rounded-full border border-dashed border-border px-3 py-1">
                {x} — قريبًا
              </li>
            ))}
          </ul>
        </AyahSection>
      </div>

      {pager("bottom")}
      <p className="text-center text-xs text-muted">
        <span className="hidden sm:inline">استخدم الأسهم ← → للتنقل بين الآيات</span>
        <span className="sm:hidden">اسحب الصفحة يمينًا أو يسارًا للانتقال بين الآيات</span>
      </p>
    </article>
  );
}
