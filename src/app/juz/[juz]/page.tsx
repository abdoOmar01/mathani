import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegacyRedirect } from "@/components/LegacyRedirect";
import { getAyahsOfJuz } from "@/lib/db";
import { arNum, ayahAnchor, ayahHref } from "@/lib/quran-text";

// A juz is read on its mushaf pages; this URL (from old bookmarks and saved reading positions)
// leads there.

export function generateStaticParams() {
  return Array.from({ length: 30 }, (_, i) => ({ juz: String(i + 1) }));
}

async function load(params: PageProps<"/juz/[juz]">["params"]) {
  const { juz } = await params;
  const n = Number(juz);
  if (!/^\d+$/.test(juz) || n < 1 || n > 30) notFound();
  return n;
}

export async function generateMetadata({ params }: PageProps<"/juz/[juz]">): Promise<Metadata> {
  return { title: `الجزء ${arNum(await load(params))}`, robots: { index: false } };
}

export default async function JuzRedirect({ params }: PageProps<"/juz/[juz]">) {
  const ayahs = getAyahsOfJuz(await load(params));
  const pages = Object.fromEntries(ayahs.map((a) => [ayahAnchor(a.surah, a.ayah), a.page]));
  const first = ayahs[0];
  return <LegacyRedirect pages={pages} fallback={ayahHref(first.surah, first.ayah, first.page)} />;
}
