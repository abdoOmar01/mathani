import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AyahList } from "@/components/AyahList";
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
      <header className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">الجزء {arNum(juz)}</h1>
        <nav className="flex gap-1 flex-wrap justify-end max-w-[60%]">
          {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
            <Link
              key={n}
              href={`/juz/${n}`}
              className={`size-7 grid place-items-center rounded-md text-xs ${
                n === juz ? "bg-accent text-surface" : "border border-border hover:border-accent"
              }`}
            >
              {arNum(n)}
            </Link>
          ))}
        </nav>
      </header>

      {groups.map((g) => {
        const s = surahs[g.surah - 1];
        return (
          <section key={g.surah} className="space-y-4">
            <h2 className="text-xl font-bold text-center">
              <Link href={`/surah/${s.id}`} className="hover:text-accent">
                سورة {s.name_ar}
              </Link>
            </h2>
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
