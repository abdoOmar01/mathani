import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegacyRedirect } from "@/components/LegacyRedirect";
import { getAyahsOfSurah, getSurah } from "@/lib/db";
import { ayahAnchor, surahHref } from "@/lib/quran-text";

// Surahs are read on their mushaf pages; this URL (from old bookmarks and saved reading
// positions) leads there.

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
  return { title: `سورة ${s.name_ar}`, robots: { index: false } };
}

export default async function SurahRedirect({ params }: PageProps<"/surah/[surah]">) {
  const s = await load(params);
  const ayahs = getAyahsOfSurah(s.id);
  const pages = Object.fromEntries(ayahs.map((a) => [ayahAnchor(a.surah, a.ayah), a.page]));
  return <LegacyRedirect pages={pages} fallback={surahHref(s.id, ayahs[0].page)} surah={s.id} />;
}
