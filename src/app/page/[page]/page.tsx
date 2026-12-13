import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { notFound } from "next/navigation";
import { AyahText } from "@/components/AyahText";
import { PageKeys } from "@/components/PageKeys";
import { TrackReading } from "@/components/ReadingProgress";
import { getAyahsOfPage, getSurahs, getWaqfTypeMap, type Ayah } from "@/lib/db";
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

export default async function MushafPage({ params }: PageProps<"/page/[page]">) {
  const page = await load(params);
  const ayahs = getAyahsOfPage(page);
  const surahs = getSurahs();
  const waqfTypes = getWaqfTypeMap();

  const groups: { surah: number; ayahs: Ayah[] }[] = [];
  for (const a of ayahs) {
    const last = groups.at(-1);
    if (last?.surah === a.surah) last.ayahs.push(a);
    else groups.push({ surah: a.surah, ayahs: [a] });
  }
  const first = ayahs[0];
  const prev = page > 1 ? `/page/${page - 1}` : undefined;
  const next = page < PAGES ? `/page/${page + 1}` : undefined;
  const label = `الصفحة ${arNum(page)} · سورة ${surahs[first.surah - 1].name_ar}`;

  const pager = (
    <nav className="flex items-center justify-between text-sm" aria-label="تصفح الصفحات">
      {prev ? (
        <Link href={prev} className="text-accent hover:underline">
          → الصفحة السابقة
        </Link>
      ) : (
        <span />
      )}
      <span className="text-muted">
        {arNum(page)} / {arNum(PAGES)}
      </span>
      {next ? (
        <Link href={next} className="text-accent hover:underline">
          الصفحة التالية ←
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );

  return (
    <article className="space-y-4">
      <PageKeys prev={prev} next={next} />
      <TrackReading href={`/page/${page}`} label={label} />

      <header className="flex justify-between text-sm text-muted">
        <span>{groups.map((g) => `سورة ${surahs[g.surah - 1].name_ar}`).join(" · ")}</span>
        <span>
          الجزء {arNum(first.juz)} · {hizbLabel(first.hizb_quarter)}
        </span>
      </header>

      {pager}

      <div className="rounded-2xl border border-border bg-surface px-5 sm:px-10 py-6 space-y-4">
        {groups.map((g) => {
          const s = surahs[g.surah - 1];
          const opensSurah = g.ayahs[0].ayah === 1;
          return (
            <section key={g.surah}>
              {opensSurah && (
                <div className="text-center my-3 space-y-2">
                  <h2 className="rounded-xl border border-gold/40 bg-accent-soft py-1.5 font-bold">
                    <Link href={`/surah/${s.id}`} className="hover:text-accent">
                      سورة {s.name_ar}
                    </Link>
                  </h2>
                  {s.basmala && <p className="quran q-basmala">{s.basmala}</p>}
                </div>
              )}
              <p className="q-page text-justify [text-align-last:center]">
                {g.ayahs.map((a) => (
                  <Fragment key={a.id}>
                    <AyahText
                      text={a.text_uthmani}
                      number={a.ayah}
                      waqfTypes={waqfTypes}
                      href={`/surah/${a.surah}/${a.ayah}`}
                    />{" "}
                  </Fragment>
                ))}
              </p>
            </section>
          );
        })}
      </div>

      {pager}
      <p className="text-center text-xs text-muted">
        اضغط على رقم الآية لعرض تفسيرها · استخدم الأسهم ← → للتنقل بين الصفحات
      </p>
    </article>
  );
}
