import Link from "next/link";
import { AyahActionButtons } from "@/components/AyahActionButtons";
import { AyahText } from "@/components/AyahText";
import type { Ayah, WaqfType } from "@/lib/db";
import { arNum } from "@/lib/quran-text";

interface Props {
  ayahs: Ayah[];
  waqfTypes: Map<string, WaqfType>;
  surahNames: string[]; // index = surah - 1
  /** Page the list is on (for "continue reading" links), e.g. "/surah/2" or "/juz/30". */
  basePath: string;
  /** Lists spanning several surahs need surah-qualified anchors (#s2a255) to stay unique. */
  multiSurah?: boolean;
}

export const ayahAnchor = (a: Ayah, multiSurah = false) =>
  multiSurah ? `s${a.surah}a${a.ayah}` : `a${a.ayah}`;

/** A list of ayahs, one per row, each with a link to its sciences page. */
export function AyahList({ ayahs, waqfTypes, surahNames, basePath, multiSurah = false }: Props) {
  return (
    <ol className="divide-y divide-border rounded-2xl border border-border bg-surface">
      {ayahs.map((a) => {
        const anchor = ayahAnchor(a, multiSurah);
        const name = surahNames[a.surah - 1];
        return (
          <li
            key={a.id}
            id={anchor}
            className="ayah-row px-4 sm:px-6 py-4 scroll-mt-16"
            data-read-href={`${basePath}#${anchor}`}
            data-read-label={`سورة ${name} · الآية ${arNum(a.ayah)}`}
          >
            <p className="q-row">
              <AyahText id={`t${a.id}`} text={a.text_uthmani} number={a.ayah} waqfTypes={waqfTypes} />
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted">
              <Link
                href={`/surah/${a.surah}/${a.ayah}`}
                className="rounded-full bg-accent-soft text-accent px-3 py-1 font-bold hover:underline"
              >
                التفسير وعلوم الآية {arNum(a.surah)}:{arNum(a.ayah)}
              </Link>
              <AyahActionButtons target={`t${a.id}`} refLabel={`${name}: ${arNum(a.ayah)}`} href={`/surah/${a.surah}/${a.ayah}`} />
              <span>الجزء {arNum(a.juz)}</span>
              <Link href={`/page/${a.page}`} className="hover:text-accent">
                الصفحة {arNum(a.page)}
              </Link>
              {a.sajda && <span className="text-gold">۩ سجدة تلاوة</span>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
