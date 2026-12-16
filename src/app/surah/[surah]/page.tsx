import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AyahList } from "@/components/AyahList";
import { SurahBanner } from "@/components/SurahBanner";
import { TrackVisibleAyahs } from "@/components/ReadingProgress";
import { getAyahsOfSurah, getSurah, getSurahs, getWaqfTypeMap } from "@/lib/db";
import { arNum, revelationLabel } from "@/lib/quran-text";

export function generateStaticParams() {
  return Array.from({ length: 114 }, (_, i) => ({ surah: String(i + 1) }));
}

async function load(params: PageProps<"/surah/[surah]">["params"]) {
  const { surah } = await params;
  const s = /^\d+$/.test(surah) ? getSurah(Number(surah)) : undefined;
  if (!s) notFound();
  return s;
}

export async function generateMetadata({ params }: PageProps<"/surah/[surah]">): Promise<Metadata> {
  const s = await load(params);
  return { title: `سورة ${s.name_ar}` };
}

export default async function SurahPage({ params }: PageProps<"/surah/[surah]">) {
  const s = await load(params);
  const ayahs = getAyahsOfSurah(s.id);
  return (
    <article className="space-y-6">
      <header className="text-center space-y-2">
        <SurahBanner surah={s} variant="heading" as="h1" link={false} />
        <p className="text-sm text-muted">
          {revelationLabel(s.revelation_type)} · آياتها {arNum(s.ayah_count)} · ترتيبها في النزول{" "}
          {arNum(s.revelation_order)} · {s.name_translit} ({s.name_en})
        </p>
        {s.basmala && <p className="quran q-basmala pt-2">{s.basmala}</p>}
      </header>

      <AyahList
        ayahs={ayahs}
        waqfTypes={getWaqfTypeMap()}
        surahNames={getSurahs().map((x) => x.name_ar)}
        basePath={`/surah/${s.id}`}
      />
      <TrackVisibleAyahs />

      <nav className="flex justify-between text-sm">
        {s.id > 1 ? (
          <Link href={`/surah/${s.id - 1}`} className="text-accent hover:underline">
            → السورة السابقة
          </Link>
        ) : (
          <span />
        )}
        {s.id < 114 && (
          <Link href={`/surah/${s.id + 1}`} className="text-accent hover:underline">
            السورة التالية ←
          </Link>
        )}
      </nav>
    </article>
  );
}
