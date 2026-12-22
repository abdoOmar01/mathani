import Link from "next/link";
import { AyahActionButtons } from "@/components/AyahActionButtons";
import { AyahText } from "@/components/AyahText";
import type { Ayah, WaqfType } from "@/lib/db";
import { arNum, ayahAnchor, ayahInfoHref, type TajweedRun } from "@/lib/quran-text";
import { playKey } from "@/lib/reciters";

/** The marks of an ayah with أسباب النزول / الناسخ والمنسوخ entries: links to those sections. */
const MARK = "rounded-full border border-accent/40 px-2.5 py-0.5 text-accent hover:bg-accent-soft";

interface Props {
  ayahs: Ayah[];
  waqfTypes: Map<string, WaqfType>;
  surahNames: string[]; // index = surah - 1
  tajweed?: Map<number, Record<number, TajweedRun[]>>; // by ayah id (see AyahText)
  gharib?: Map<number, Record<number, string>>; // by ayah id (see AyahText)
  mutashabih?: Map<number, Record<number, string>>; // by ayah id (see AyahText): also links to the section
  nuzul?: Map<number, [asbab: number, naskh: number]>; // by ayah id (getNuzulMarksOfPage)
  qiraat?: Map<number, [farsh: number, other: number]>; // by ayah id (getQiraatMarksOfPage)
}

/**
 * The ayahs of a mushaf page, one per row, each with a link to its sciences page (and to its asbab
 * al-nuzul and naskh sections when it has some, and to its qira'at when a word of it is read
 * differently, and to its similar places when it shares wording with another ayah). Rows are
 * anchored as #s2a255 and record the reading position (see TrackVisibleAyahs).
 */
export function AyahList({ ayahs, waqfTypes, surahNames, tajweed, gharib, mutashabih, nuzul, qiraat }: Props) {
  return (
    <ol className="divide-y divide-border rounded-2xl border border-border bg-surface">
      {ayahs.map((a) => {
        const anchor = ayahAnchor(a.surah, a.ayah);
        const name = surahNames[a.surah - 1];
        const label = `سورة ${name} · الآية ${arNum(a.ayah)}`;
        const readHref = `/page/${a.page}#${anchor}`;
        const [asbab, naskh] = nuzul?.get(a.id) ?? [0, 0];
        const [farsh] = qiraat?.get(a.id) ?? [0, 0];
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
              <AyahText id={`t${a.id}`} text={a.text_uthmani} number={a.ayah} waqfTypes={waqfTypes} tajweed={tajweed?.get(a.id)} gharib={gharib?.get(a.id)} mutashabih={mutashabih?.get(a.id)} />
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
                play={playKey("hafs", a.surah, a.ayah)}
              />
              {asbab > 0 && (
                <Link href={`${ayahInfoHref(a.surah, a.ayah)}#asbab`} className={MARK}>
                  سبب النزول
                </Link>
              )}
              {naskh > 0 && (
                <Link href={`${ayahInfoHref(a.surah, a.ayah)}#naskh`} className={MARK}>
                  الناسخ والمنسوخ
                </Link>
              )}
              {farsh > 0 && (
                <Link
                  href={`${ayahInfoHref(a.surah, a.ayah)}#qiraat`}
                  className="rounded-full border border-gold/40 px-2.5 py-0.5 text-gold hover:bg-gold/10"
                  title="في هذه الآية كلمات قرأها القراء العشرة بأكثر من وجه"
                >
                  القراءات
                </Link>
              )}
              {mutashabih?.has(a.id) && (
                <Link
                  href={`${ayahInfoHref(a.surah, a.ayah)}#mutashabih`}
                  className="similar-mark rounded-full border px-2.5 py-0.5"
                  title="في هذه الآية ألفاظ تشبه ألفاظ آيات أخرى"
                >
                  المتشابه
                </Link>
              )}
              {a.sajda && <span className="text-gold">۩ سجدة تلاوة</span>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
