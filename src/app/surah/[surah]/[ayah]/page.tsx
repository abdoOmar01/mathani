import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AyahActionButtons } from "@/components/AyahActionButtons";
import { AyahText, QuranWord } from "@/components/AyahText";
import { PageTurn } from "@/components/PageTurn";
import { TrackReading } from "@/components/ReadingProgress";
import { TafsirPanel } from "@/components/TafsirPanel";
import {
  getAyah,
  getSurah,
  getSurahs,
  getTafsirsForAyah,
  getWaqfMarks,
  getWaqfTypeMap,
  getWaqfTypes,
} from "@/lib/db";
import { arNum, ayahHref, hizbLabel, revelationLabel, tokenize } from "@/lib/quran-text";

// Prerender all 6236 ayah pages.
export function generateStaticParams() {
  return getSurahs().flatMap((s) =>
    Array.from({ length: s.ayah_count }, (_, i) => ({ surah: String(s.id), ayah: String(i + 1) })),
  );
}

async function load(params: PageProps<"/surah/[surah]/[ayah]">["params"]) {
  const p = await params;
  const valid = /^\d+$/.test(p.surah) && /^\d+$/.test(p.ayah);
  const surah = valid ? getSurah(Number(p.surah)) : undefined;
  const ayah = surah ? getAyah(surah.id, Number(p.ayah)) : undefined;
  if (!surah || !ayah) notFound();
  return { surah, ayah };
}

export async function generateMetadata({
  params,
}: PageProps<"/surah/[surah]/[ayah]">): Promise<Metadata> {
  const { surah, ayah } = await load(params);
  return {
    title: `تفسير سورة ${surah.name_ar} الآية ${arNum(ayah.ayah)}`,
    description: ayah.text_simple,
  };
}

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

export default async function AyahPage({ params }: PageProps<"/surah/[surah]/[ayah]">) {
  const { surah, ayah } = await load(params);

  const tafsirs = getTafsirsForAyah(surah.id, ayah.ayah);
  const waqfMarks = getWaqfMarks(ayah.id);
  const waqfTypes = new Map(getWaqfTypes().map((w) => [w.key, w]));
  const words = tokenize(ayah.text_uthmani).flatMap((t) => (t.kind === "word" ? [t.text] : []));

  const prev =
    ayah.ayah > 1
      ? { s: surah.id, a: ayah.ayah - 1 }
      : surah.id > 1
        ? { s: surah.id - 1, a: getSurah(surah.id - 1)!.ayah_count }
        : null;
  const next =
    ayah.ayah < surah.ayah_count
      ? { s: surah.id, a: ayah.ayah + 1 }
      : surah.id < 114
        ? { s: surah.id + 1, a: 1 }
        : null;

  const prevHref = prev && `/surah/${prev.s}/${prev.a}`;
  const nextHref = next && `/surah/${next.s}/${next.a}`;

  // The ayah on its mushaf page (the reader scrolls to it there).
  const inReader = ayahHref(surah.id, ayah.ayah, ayah.page);
  const toPageLabel = `العودة إلى الصفحة ${arNum(ayah.page)} في المصحف`;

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
    ["السورة", `${surah.name_ar} (${revelationLabel(surah.revelation_type)})`],
    ["رقم الآية", `${arNum(ayah.ayah)} من ${arNum(surah.ayah_count)}`],
    ["الجزء", arNum(ayah.juz)],
    ["الحزب", hizbLabel(ayah.hizb_quarter)],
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
      <TrackReading
        href={`/surah/${surah.id}/${ayah.ayah}`}
        label={`سورة ${surah.name_ar} · الآية ${arNum(ayah.ayah)}`}
      />
      <div className="flex items-center justify-between gap-3">
        <nav className="min-w-0 truncate text-sm text-muted">
          <Link href={inReader} className="hover:text-accent">
            سورة {surah.name_ar}
          </Link>{" "}
          / الآية {arNum(ayah.ayah)}
        </nav>
        <Link href={inReader} className="pager-btn shrink-0 text-sm" aria-label={toPageLabel}>
          <BookIcon />
          العودة إلى الصفحة {arNum(ayah.page)}
        </Link>
      </div>
      {pager("top")}

      <div className="turn-page space-y-8">
        <section className="rounded-2xl border border-border bg-surface px-5 sm:px-8 py-6 text-center">
          <p className="q-hero">
            <AyahText id="ayah-text" text={ayah.text_uthmani} number={ayah.ayah} waqfTypes={getWaqfTypeMap()} />
          </p>
          <div className="mt-3 flex justify-center gap-2 text-xs text-muted">
            <AyahActionButtons
              target="ayah-text"
              refLabel={`${surah.name_ar}: ${arNum(ayah.ayah)}`}
              href={`/surah/${surah.id}/${ayah.ayah}`}
            />
          </div>
        </section>

        <section>
          <h2 className="text-lg font-bold mb-3">بيانات الآية</h2>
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
        </section>

        <section>
          <h2 className="text-lg font-bold mb-3">الوقف والابتداء</h2>
          {waqfMarks.length === 0 ? (
            <p className="text-sm text-muted">
              لا توجد علامات وقف داخل هذه الآية في مصحف المدينة؛ والوقف على رأس الآية حسن.
            </p>
          ) : (
            <ul className="space-y-2">
              {waqfMarks.map((m, i) => {
                const w = waqfTypes.get(m.type);
                return (
                  <li key={i} className="flex gap-3 items-center rounded-xl border border-border bg-surface px-4 py-3">
                    <span className="grid place-items-center min-w-12 h-12 px-2 shrink-0 rounded-xl bg-accent-soft text-accent text-xl font-bold">
                      {w?.symbol}
                    </span>
                    <span className="text-sm">
                      <strong>{w?.name}</strong>
                      <span className="text-muted mx-2">
                        بعد كلمة <span className="quran text-lg text-foreground"><QuranWord text={words[m.word_index]} /></span>
                      </span>
                      <span className="block text-muted">{w?.rule}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="text-xs text-muted mt-2">
            علامات الوقف بحسب مصحف المدينة النبوية (رواية حفص عن عاصم).
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold mb-3">التفسير</h2>
          <div className="rounded-2xl border border-border bg-surface px-5 sm:px-6 py-5">
            {tafsirs.length === 0 && (
              <p className="text-muted">لا يوجد تفسير لهذه الآية في المصادر المتاحة.</p>
            )}
            <TafsirPanel
              tabs={tafsirs.map((t) => ({
                id: t.source_id,
                short: TAFSIR_SHORT[t.source_id] ?? t.title,
                title: t.title,
                author: t.author,
                ayahFrom: t.ayah_from,
                ayahTo: t.ayah_to,
                html: t.html,
              }))}
            />
          </div>
        </section>

        <section>
          <h2 className="text-lg font-bold mb-3">علوم أخرى</h2>
          <ul className="flex flex-wrap gap-2 text-sm text-muted">
            {["أسباب النزول", "الناسخ والمنسوخ", "القراءات", "الإعراب", "المتشابه اللفظي"].map((x) => (
              <li key={x} className="rounded-full border border-dashed border-border px-3 py-1">
                {x} — قريبًا
              </li>
            ))}
          </ul>
        </section>
      </div>

      {pager("bottom")}
      <p className="text-center text-xs text-muted">
        <span className="hidden sm:inline">استخدم الأسهم ← → للتنقل بين الآيات</span>
        <span className="sm:hidden">اسحب الصفحة يمينًا أو يسارًا للانتقال بين الآيات</span>
      </p>
    </article>
  );
}
