"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Fragment, useSyncExternalStore } from "react";
import { MarkedWords } from "@/components/MarkedWords";
import { PairRow, NoteText } from "@/components/MutashabihSection";
import { Picker } from "@/components/Picker";
import { Segmented } from "@/components/Segmented";
import { Credit, Loading, useDataFile } from "@/components/NuzulSections";
import { mutashabihFile, surahFile, type DataMeta, type MutashabihData, type SurahData } from "@/lib/ayah-data";
import { placesCount } from "@/lib/mutashabih";
import { readPref, subscribePrefs, writePref } from "@/lib/prefs";
import { arNum, ayahInfoHref, tokenize } from "@/lib/quran-text";
import { surahMatcher } from "@/lib/search";

/** The saved filter: "all", or (by default) only the places whose wording differs. */
export const MUTASHABIH_FILTER_KEY = "mutashabih-filter";

const FILTERS: ["diff" | "all", string][] = [
  ["diff", "ما اختلف لفظه"],
  ["all", "كل المواضع"],
];

/**
 * A surah's المتشابه اللفظي, ayah by ayah (/mutashabihat/?s=2): each ayah's similar places with the
 * words that differ marked, al-Karmani's explanation under them, then the spans the surah repeats
 * in many places. One static page; the surah is read from the URL and its files from /data/.
 */
export function MutashabihBrowser() {
  const meta = useDataFile<DataMeta>("/data/meta.json", true);
  if (meta.status !== "done") return <Loading state={meta} what="بيانات السور" />;
  return <Browser meta={meta.data} />;
}

function Browser({ meta }: { meta: DataMeta }) {
  const params = useSearchParams();
  const router = useRouter();
  const s = Number(params.get("s"));
  const surah = Number.isInteger(s) && s >= 1 && s <= 114 ? s : 2;
  const filter = useSyncExternalStore(subscribePrefs, () => readPref(MUTASHABIH_FILTER_KEY) ?? "diff", () => "diff");
  const similar = useDataFile<MutashabihData>(mutashabihFile(surah), true);
  const text = useDataFile<SurahData>(surahFile(surah), true);
  const name = meta.surahs[surah - 1].name;
  const surahs = meta.surahs.map((x, i) => ({ value: String(i + 1), title: `${arNum(i + 1)}. ${x.name}` }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-56 items-center gap-2 text-sm">
          <span className="text-muted">السورة</span>
          <Picker
            label="السورة"
            value={String(surah)}
            options={surahs}
            onChange={(n) => router.push(`/mutashabihat/?s=${n}`)}
            filter={{
              placeholder: "اسم السورة أو رقمها",
              matcher: (q) => {
                const matches = surahMatcher(q);
                return ({ value }) => matches(Number(value), meta.surahs[Number(value) - 1].name, meta.surahs[Number(value) - 1].translit);
              },
            }}
          />
        </div>
        <Segmented
          label="المواضع المعروضة"
          value={filter === "all" ? "all" : "diff"}
          options={FILTERS}
          onChange={(key) => writePref(MUTASHABIH_FILTER_KEY, key)}
          className="flex rounded-full border border-border p-0.5 text-sm"
          itemClass={(on) => `rounded-full px-3 py-1 ${on ? "bg-accent text-surface" : "text-muted hover:text-accent"}`}
        />
      </div>

      {similar.status !== "done" || text.status !== "done" ? (
        <Loading state={similar.status !== "done" ? similar : text} what={`متشابه سورة ${name}`} />
      ) : (
        <SurahList surah={surah} data={similar.data} text={text.data} meta={meta} all={filter === "all"} />
      )}

      <nav className="flex justify-between text-sm">
        {surah > 1 ? (
          <Link href={`/mutashabihat/?s=${surah - 1}`} className="text-accent hover:underline">
            → سورة {meta.surahs[surah - 2].name}
          </Link>
        ) : (
          <span />
        )}
        {surah < 114 && (
          <Link href={`/mutashabihat/?s=${surah + 1}`} className="text-accent hover:underline">
            سورة {meta.surahs[surah].name} ←
          </Link>
        )}
      </nav>
    </div>
  );
}

function SurahList({ surah, data, text, meta, all }: { surah: number; data: MutashabihData; text: SurahData; meta: DataMeta; all: boolean }) {
  const book = meta.mutashabihBook;
  const wordsOf = (ayah: number) => tokenize(text.ayahs[ayah - 1].text).flatMap((t) => (t.kind === "word" ? [t.text] : []));
  // A pair inside the surah is listed once, at its first ayah.
  const pairs = data.pairs.filter(([ayah, , , diffs, [os, oa, , , , , odiffs]]) => {
    if (os === surah && oa < ayah) return false;
    return all || diffs.length > 0 || odiffs.length > 0;
  });
  const ayahs = [...new Set([...pairs.map((p) => p[0]), ...data.notes.flatMap((n) => (n[1] === null ? [] : [n[1]]))])].sort((x, y) => x - y);
  const whole = data.notes.filter((n) => n[1] === null);
  const groups = data.groups.filter((g) => g[1].some(([s]) => s === surah));

  if (!ayahs.length && !whole.length && !(all && groups.length)) {
    return <p className="text-sm text-muted">لا مواضع في هذه السورة{all ? "" : " اختلف لفظها، وانظر «كل المواضع»"}.</p>;
  }
  return (
    <div className="space-y-6">
      {whole.map((n) => (
        <article key={n[0]} className="rounded-xl border border-border bg-surface px-4 py-3 text-sm leading-8">
          <NoteText note={n} surah={surah} ayah={null} />
          <Credit book={book} page={n[4]} sourcePage={n[5]} />
        </article>
      ))}
      {ayahs.map((ayah) => {
        const mine = pairs.filter((p) => p[0] === ayah);
        const notes = data.notes.filter((n) => n[1] === ayah);
        return (
          <section key={ayah} id={`a${ayah}`} className="space-y-2 scroll-mt-16">
            <h2 className="text-sm font-bold">
              <Link href={ayahInfoHref(surah, ayah) + "#mutashabih"} className="text-accent hover:underline">
                الآية {arNum(ayah)}
              </Link>
            </h2>
            {mine.length > 0 && (
              <ul className="space-y-2">
                {mine.map((p, i) => (
                  <PairRow key={i} pair={p} words={wordsOf(ayah)} surah={surah} surahs={meta.surahs} />
                ))}
              </ul>
            )}
            {notes.map((n) => (
              <article key={n[0]} className="rounded-xl bg-accent-soft/50 px-4 py-3 text-sm leading-8">
                <p className="mb-1 text-xs font-semibold text-muted">توجيه المتشابه</p>
                <NoteText note={n} surah={surah} ayah={ayah} />
                <Credit book={book} page={n[4]} sourcePage={n[5]} />
              </article>
            ))}
          </section>
        );
      })}
      {all && groups.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-bold">عبارات تكررت بلفظها في مواضع كثيرة</h2>
          <ul className="space-y-2">
            {groups.map(([words, places], i) => (
              <li key={i} className="rounded-xl border border-border bg-surface px-4 py-3 text-sm">
                <p className="text-lg leading-loose">
                  <MarkedWords words={words} diffs={[]} />
                </p>
                <p className="mt-1 text-xs text-muted">تكررت في {placesCount(places.length)}:</p>
                <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  {places.map(([s, a], k) => (
                    <Fragment key={k}>
                      <Link href={ayahInfoHref(s, a)} className="text-accent underline whitespace-nowrap">
                        {s === surah ? `الآية ${arNum(a)}` : `${meta.surahs[s - 1].name} ${arNum(a)}`}
                      </Link>
                    </Fragment>
                  ))}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
