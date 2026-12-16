import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AyahList } from "@/components/AyahList";
import { RevealCurrent } from "@/components/RevealCurrent";
import { SurahBanner } from "@/components/SurahBanner";
import { TrackVisibleAyahs } from "@/components/ReadingProgress";
import { getAyahsOfJuz, getSurahs, getWaqfTypeMap, type Ayah } from "@/lib/db";
import { arNum } from "@/lib/quran-text";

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
  return { title: `الجزء ${arNum(await load(params))}` };
}

export default async function JuzPage({ params }: PageProps<"/juz/[juz]">) {
  const juz = await load(params);
  const surahs = getSurahs();
  const waqfTypes = getWaqfTypeMap();
  const surahNames = surahs.map((s) => s.name_ar);

  // Group the juz's ayahs by surah.
  const groups: { surah: number; ayahs: Ayah[] }[] = [];
  for (const a of getAyahsOfJuz(juz)) {
    const last = groups.at(-1);
    if (last?.surah === a.surah) last.ayahs.push(a);
    else groups.push({ surah: a.surah, ayahs: [a] });
  }

  return (
    <article className="space-y-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-3xl font-bold">الجزء {arNum(juz)}</h1>
        {/* Phones: one scrollable row of finger-sized buttons; larger screens: a compact grid. */}
        <nav
          id="juz-list"
          aria-label="الأجزاء"
          className="-mx-3 flex gap-1.5 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:max-w-[60%] sm:flex-wrap sm:justify-end sm:gap-1 sm:px-0 sm:pb-0"
        >
          {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
            <Link
              key={n}
              href={`/juz/${n}`}
              aria-current={n === juz ? "page" : undefined}
              className={`size-10 shrink-0 grid place-items-center rounded-lg text-sm sm:size-7 sm:rounded-md sm:text-xs ${
                n === juz ? "bg-accent text-surface" : "border border-border hover:border-accent"
              }`}
            >
              {arNum(n)}
            </Link>
          ))}
        </nav>
        <RevealCurrent list="juz-list" />
      </header>

      {groups.map((g) => {
        const s = surahs[g.surah - 1];
        return (
          <section key={g.surah} className="space-y-4">
            <SurahBanner surah={s} variant="heading" />
            {g.ayahs[0].ayah === 1 && s.basmala && (
              <p className="quran q-basmala text-center">{s.basmala}</p>
            )}
            <AyahList
              ayahs={g.ayahs}
              waqfTypes={waqfTypes}
              surahNames={surahNames}
              basePath={`/juz/${juz}`}
              multiSurah
            />
          </section>
        );
      })}
      <TrackVisibleAyahs />
    </article>
  );
}
