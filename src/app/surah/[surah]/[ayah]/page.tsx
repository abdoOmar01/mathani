import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AyahActionButtons } from "@/components/AyahActionButtons";
import { AyahNote } from "@/components/AyahNote";
import { AyahText, QuranWord } from "@/components/AyahText";
import { PageTurn } from "@/components/PageTurn";
import { TrackReading } from "@/components/ReadingProgress";
import { TafsirPanel } from "@/components/TafsirPanel";
import { TajweedSection } from "@/components/TajweedSection";
import {
  getAyah,
  getSurah,
  getSurahs,
  getTafsirsForAyah,
  getTajweedMarks,
  getTajweedRules,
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

  // Above the ayah and, on phones, kept at the bottom of the screen while reading its tafsir.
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
      <span className="text-muted tabular-nums">
        {arNum(surah.id)}:{arNum(ayah.ayah)}
      </span>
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

  const inReader = ayahHref(surah.id, ayah.ayah, ayah.page);
  const place = { key: `${surah.id}:${ayah.ayah}`, label: `سورة ${surah.name_ar} · الآية ${arNum(ayah.ayah)}`, href: inReader };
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
    ["المنزل", arNum(ayah.manzil)],
  ];
  if (ayah.sajda) info.push(["السجدة", "في هذه الآية موضع سجدة تلاوة ۩"]);

  return (
    <article className="space-y-6">
      <PageTurn prev={prevHref ?? undefined} next={nextHref ?? undefined} />
      <TrackReading
        href={`/surah/${surah.id}/${ayah.ayah}`}
        label={`سورة ${surah.name_ar} · الآية ${arNum(ayah.ayah)}`}
      />
      <nav className="text-sm text-muted">
        <Link href={inReader} className="hover:text-accent">
          سورة {surah.name_ar}
        </Link>{" "}
        / الآية {arNum(ayah.ayah)}
      </nav>
      {pager("top")}

      <div className="turn-page space-y-8">
        <section className="rounded-2xl border border-border bg-surface px-5 sm:px-8 py-6 text-center">
          <p className="q-hero">
            <AyahText id="ayah-text" text={ayah.text_uthmani} number={ayah.ayah} waqfTypes={getWaqfTypeMap()} wordSpans />
          </p>
          <div className="mt-3 flex justify-center gap-2 text-xs text-muted">
            <AyahActionButtons
              target="ayah-text"
              refLabel={`${surah.name_ar}: ${arNum(ayah.ayah)}`}
              href={`/surah/${surah.id}/${ayah.ayah}`}
              bookmark={place}
            />
          </div>
          <div className="mt-3 text-start">
            <AyahNote noteKey={place.key} href={place.href} label={place.label} />
          </div>
        </section>

        <section>
          <h2 className="text-lg font-bold mb-3">بيانات الآية</h2>
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {info.map(([k, v]) => (
              <div key={k} className="rounded-xl border border-border bg-surface px-3 py-2">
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
          <h2 className="text-lg font-bold mb-3">أحكام التجويد</h2>
          <TajweedSection marks={getTajweedMarks(ayah.id)} rules={getTajweedRules()} words={words} target="ayah-text" />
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
