import Link from "next/link";
import { InstallPrompt } from "@/components/InstallPrompt";
import { KhatmaCard } from "@/components/Khatma";
import { ContinueReading } from "@/components/ReadingProgress";
import { OfflineNews } from "@/components/OfflineNews";
import { SavedList } from "@/components/SavedList";
import { SurahFilter } from "@/components/SurahFilter";
import { getJuzStarts, getSurahStartPages, getSurahs } from "@/lib/db";
import { arNum, ayahHref, revelationLabel, surahHref } from "@/lib/quran-text";

export default function Home() {
  const surahs = getSurahs();
  const juzs = getJuzStarts();
  const starts = getSurahStartPages();

  // Rows carry their names (data-*) for the filter (SurahFilter).
  const surahList = (
    <ul className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
      {surahs.map((s) => (
        <li key={s.id} data-id={s.id} data-name={s.name_ar} data-translit={`${s.name_translit} ${s.name_en}`}>
          <Link
            href={surahHref(s.id, starts[s.id - 1])}
            className="flex items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2.5 hover:border-accent transition-colors"
          >
            <span className="grid place-items-center size-9 shrink-0 rounded-lg bg-accent-soft text-accent text-sm font-bold">
              {arNum(s.id)}
            </span>
            <span className="flex-1 min-w-0">
              <span className="block font-bold">سورة {s.name_ar}</span>
              <span className="block text-xs text-muted">
                {revelationLabel(s.revelation_type)} · {arNum(s.ayah_count)} آية
              </span>
            </span>
            <span className="text-xs text-muted" dir="ltr">
              {s.name_translit}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );

  const juzList = (
    <ul className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2">
      {juzs.map((j) => (
        <li key={j.juz}>
          <Link
            href={ayahHref(j.surah, j.ayah, j.page)}
            className="block rounded-xl border border-border bg-surface px-3 py-2 text-center hover:border-accent transition-colors"
          >
            <span className="block font-bold">الجزء {arNum(j.juz)}</span>
            <span className="block text-xs text-muted">
              {surahs[j.surah - 1].name_ar} {arNum(j.ayah)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-10">
      <div className="space-y-3">
        <ContinueReading />
        <KhatmaCard />
      </div>
      <SavedList limit={5} />
      <InstallPrompt />
      <OfflineNews />
      {/* The header's «السور» (/#surahs) and «الأجزاء» (/#juz) both land here, and SurahFilter opens the tab. */}
      <section id="juz" className="scroll-mt-16">
        <div id="surahs" className="scroll-mt-16" />
        <h1 className="text-2xl font-bold mb-1">القرآن الكريم</h1>
        <p className="text-muted text-sm mb-5">
          اختر سورة أو جزءًا لقراءته بالرسم العثماني صفحةً صفحة، أو آيةً آية مع تفسير كل آية وعلومها. أو{" "}
          <Link href="/page/1" className="text-accent hover:underline">ابدأ من الصفحة الأولى</Link>، أو{" "}
          <Link href="/search" className="text-accent hover:underline">ابحث في القرآن</Link>، أو راجع{" "}
          <Link href="/mutashabihat" className="text-accent hover:underline">المتشابه اللفظي</Link> سورةً سورة.
        </p>
        <SurahFilter surahs={surahList} juz={juzList} />
      </section>
    </div>
  );
}
