"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { withBase } from "@/lib/base-path";
import { arNum, ayahHref, ayahInfoHref, surahHref } from "@/lib/quran-text";
import { ayahIndex, findJumps, fold, searchAyahs, type Hit, type Jump, type SearchIndex } from "@/lib/search";

const PAGE_SIZE = 50;

// Loaded once per session; the service worker keeps it for offline use.
let indexPromise: Promise<{ index: SearchIndex; folded: string[] }> | undefined;
const loadIndex = () =>
  (indexPromise ??= fetch(withBase("/search-index.json"))
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<SearchIndex>;
    })
    .then((index) => ({ index, folded: index.texts.map(fold) }))
    .catch((e) => {
      indexPromise = undefined; // allow a retry
      throw e;
    }));

function Highlight({ hit }: { hit: Hit }) {
  const parts: React.ReactNode[] = [];
  let pos = 0;
  hit.ranges.forEach(([a, b], i) => {
    if (a > pos) parts.push(hit.text.slice(pos, a));
    parts.push(
      <mark key={i} className="bg-accent-soft text-accent rounded px-0.5">
        {hit.text.slice(a, b)}
      </mark>,
    );
    pos = b;
  });
  parts.push(hit.text.slice(pos));
  return <>{parts}</>;
}

/** The ayah on its mushaf page, if the index knows the page (indexes cached by older versions don't). */
function readerHref(index: SearchIndex, surah: number, ayah: number, at = ayahIndex(index, surah, ayah)) {
  const page = index.pages?.[at];
  return page ? ayahHref(surah, ayah, page) : undefined;
}

function jumpLink(j: Jump, index: SearchIndex): { href: string; label: string; reader?: string } {
  const { names, starts } = index;
  switch (j.kind) {
    case "ayah":
      return {
        href: ayahInfoHref(j.surah, j.ayah),
        label: `سورة ${names[j.surah - 1]} — الآية ${arNum(j.ayah)}`,
        reader: readerHref(index, j.surah, j.ayah),
      };
    case "surah":
      // An index cached before `starts` existed: the old surah URL redirects to the page.
      return { href: starts ? surahHref(j.surah, starts[j.surah - 1]) : `/surah/${j.surah}`, label: `سورة ${names[j.surah - 1]}` };
    case "page":
      return { href: `/page/${j.page}`, label: `الصفحة ${arNum(j.page)}` };
  }
}

export function SearchClient() {
  const router = useRouter();
  const params = useSearchParams();
  const [query, setQuery] = useState(() => params.get("q") ?? "");
  const deferred = useDeferredValue(query);
  const [data, setData] = useState<{ index: SearchIndex; folded: string[] } | null>(null);
  const [error, setError] = useState(false);
  const [shown, setShown] = useState(PAGE_SIZE);
  const [lastQuery, setLastQuery] = useState(deferred);

  useEffect(() => {
    loadIndex().then(setData, () => setError(true));
  }, []);

  // Keep the URL in sync so results can be shared and survive reloads.
  useEffect(() => {
    const t = setTimeout(() => {
      const url = deferred.trim() ? `/search?q=${encodeURIComponent(deferred.trim())}` : "/search";
      router.replace(url, { scroll: false });
    }, 400);
    return () => clearTimeout(t);
  }, [deferred, router]);

  // Show the first page again whenever the query changes.
  if (lastQuery !== deferred) {
    setLastQuery(deferred);
    setShown(PAGE_SIZE);
  }

  const result = useMemo(() => {
    if (!data || !deferred.trim()) return null;
    return {
      jumps: findJumps(data.index, deferred),
      hits: searchAyahs(data.index, deferred, data.folded),
    };
  }, [data, deferred]);

  return (
    <div className="space-y-6">
      <input
        type="search"
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="ابحث بكلمة أو عبارة، أو اكتب مرجعًا مثل ٢:٢٥٥ أو «الكهف ١٠» أو «صفحة ٥٠»"
        aria-label="البحث في القرآن"
        className="w-full rounded-2xl border border-border bg-surface px-5 py-4 text-lg outline-none focus:border-accent"
      />

      {error && <p className="text-sm text-red-600">تعذّر تحميل فهرس البحث. تحقّق من الاتصال ثم أعد المحاولة.</p>}
      {!data && !error && deferred.trim() && <p className="text-sm text-muted">جارٍ تحميل فهرس البحث…</p>}

      {data && !deferred.trim() && (
        <div className="text-sm text-muted space-y-1">
          <p>يتجاهل البحث التشكيل والفروق بين صور الهمزة والتاء المربوطة والألف المقصورة.</p>
          <p>
            أمثلة:{" "}
            {["الحي القيوم", "يأيها الذين آمنوا", "٢:٢٥٥", "يس", "صفحة ٢٩٣"].map((ex) => (
              <button
                key={ex}
                onClick={() => setQuery(ex)}
                className="mx-1 rounded-full border border-border px-3 py-0.5 hover:border-accent"
              >
                {ex}
              </button>
            ))}
          </p>
        </div>
      )}

      {result && data && (
        <>
          {result.jumps.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {result.jumps.map((j) => {
                const { href, label, reader } = jumpLink(j, data.index);
                return (
                  <li key={href} className="flex flex-wrap items-center gap-2">
                    <Link
                      href={href}
                      className="inline-block rounded-xl bg-accent text-surface px-4 py-2 font-bold hover:opacity-90"
                    >
                      ← {label}
                    </Link>
                    {reader && (
                      <Link href={reader} className="rounded-xl border border-accent text-accent px-3 py-2 text-sm hover:bg-accent-soft">
                        في المصحف
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <p className="text-sm text-muted" aria-live="polite">
            {result.hits.length ? `${arNum(result.hits.length)} آية` : result.jumps.length ? "" : "لا توجد نتائج"}
          </p>

          <ol className="divide-y divide-border rounded-2xl border border-border bg-surface">
            {result.hits.slice(0, shown).map((h) => {
              const reader = readerHref(data.index, h.surah, h.ayah, h.at);
              return (
                <li key={`${h.surah}:${h.ayah}`} className="relative">
                  <Link href={ayahInfoHref(h.surah, h.ayah)} className="block px-5 py-3 hover:bg-accent-soft/40">
                    <span className="block text-xs text-muted mb-1">
                      سورة {data.index.names[h.surah - 1]} · {arNum(h.surah)}:{arNum(h.ayah)}
                    </span>
                    <span className="text-lg leading-9">
                      <Highlight hit={h} />
                    </span>
                  </Link>
                  {/* Beside the result's reference line, so the two links never overlap. */}
                  {reader && (
                    <Link
                      href={reader}
                      className="absolute top-2 end-4 rounded-full border border-border px-2.5 py-0.5 text-xs text-accent bg-surface hover:border-accent"
                    >
                      في المصحف
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>

          {result.hits.length > shown && (
            <button
              onClick={() => setShown((n) => n + PAGE_SIZE)}
              className="w-full rounded-xl border border-border py-2 text-sm hover:border-accent"
            >
              عرض المزيد ({arNum(result.hits.length - shown)} متبقية)
            </button>
          )}
        </>
      )}
    </div>
  );
}
