import Link from "next/link";
import { AyahActionButtons } from "@/components/AyahActionButtons";
import { AyahText } from "@/components/AyahText";
import type { Ayah, WaqfType } from "@/lib/db";
import { arNum, ayahAnchor, ayahInfoHref, type TajweedRun } from "@/lib/quran-text";

interface Props {
  ayahs: Ayah[];
  waqfTypes: Map<string, WaqfType>;
  surahNames: string[]; // index = surah - 1
  tajweed?: Map<number, Record<number, TajweedRun[]>>; // by ayah id (see AyahText)
  gharib?: Map<number, Record<number, string>>; // by ayah id (see AyahText)
}

/**
 * The ayahs of a mushaf page, one per row, each with a link to its sciences page. Rows are
 * anchored as #s2a255 and record the reading position (see TrackVisibleAyahs).
 */
export function AyahList({ ayahs, waqfTypes, surahNames, tajweed, gharib }: Props) {
  return (
    <ol className="divide-y divide-border rounded-2xl border border-border bg-surface">
      {ayahs.map((a) => {
        const anchor = ayahAnchor(a.surah, a.ayah);
        const name = surahNames[a.surah - 1];
        const label = `سورة ${name} · الآية ${arNum(a.ayah)}`;
        const readHref = `/page/${a.page}#${anchor}`;
        return (
          <li
            key={a.id}
            id={anchor}
            data-anchor={anchor}
            className="ayah-row px-4 sm:px-6 py-4 scroll-mt-16"
            data-read-href={readHref}
            data-read-label={label}
          >
            <p className="q-row">
              <AyahText id={`t${a.id}`} text={a.text_uthmani} number={a.ayah} waqfTypes={waqfTypes} tajweed={tajweed?.get(a.id)} gharib={gharib?.get(a.id)} />
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted">
              <Link
                href={ayahInfoHref(a.surah, a.ayah)}
                className="rounded-full bg-accent-soft text-accent px-3 py-1 font-bold hover:underline"
              >
                التفسير وعلوم الآية {arNum(a.surah)}:{arNum(a.ayah)}
              </Link>
              <AyahActionButtons
                target={`t${a.id}`}
                refLabel={`${name}: ${arNum(a.ayah)}`}
                href={ayahInfoHref(a.surah, a.ayah)}
                bookmark={{ key: `${a.surah}:${a.ayah}`, label, href: readHref }}
              />
              {a.sajda && <span className="text-gold">۩ سجدة تلاوة</span>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
