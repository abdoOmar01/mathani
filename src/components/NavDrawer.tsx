"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useRiwaya } from "@/components/RiwayaRedirect";
import type { NavIndex } from "@/lib/db";
import { load as loadData, partLabel, riwayaHref, riwayaNavFile, type RiwayaNav } from "@/lib/ayah-data";
import { withBase } from "@/lib/base-path";
import { arNum, ayahHref, hizbLabel, surahAnchor, surahHref } from "@/lib/quran-text";
import { normalizeQuery, surahMatcher } from "@/lib/search";

const PAGES = 604;
const DRAWER_ID = "nav-drawer";

let indexPromise: Promise<NavIndex> | undefined;
const loadIndex = () =>
  (indexPromise ??= fetch(withBase("/nav-index.json"))
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<NavIndex>;
    })
    .catch((e) => {
      indexPromise = undefined; // try again next time (e.g. back online)
      throw e;
    }));

/** The page being read: /page/N, or the surah of a tafsir page (/surah/S/A). */
function usePlace(index: NavIndex | undefined) {
  const path = usePathname();
  const page = /^\/page\/(\d+)/.exec(path)?.[1];
  const surahOfAyah = /^\/surah\/(\d+)/.exec(path)?.[1];
  if (!index) return {};
  if (page) {
    const n = Number(page);
    const surah = index.surahs.findLastIndex((s) => s[3] <= n) + 1;
    const quarter = index.quarters.findLastIndex((q) => q[2] <= n) + 1;
    return { page: n, surah, quarter };
  }
  if (surahOfAyah) return { surah: Number(surahOfAyah) };
  return {};
}

const Chevron = () => (
  <svg viewBox="0 0 24 24" className="size-4 shrink-0 transition-transform nav-chevron" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
    <path d="m15 6-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/**
 * The navigation sidebar: a menu button in the site header opens a panel from the side (a
 * popover, so a tap outside or Escape closes it) to go straight to any page number, surah, juz or
 * hizb quarter. Its data (nav-index.json, a few KB) is fetched when the button is first pointed
 * at or opened, not carried by every page. With another riwaya chosen in the settings, it is that
 * riwaya's mushaf: its page numbers, its ayah counts and its divisions (/data/riwaya/<r>/nav.json).
 */
export function NavDrawer() {
  const router = useRouter();
  const drawer = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState<NavIndex>();
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<"surahs" | "juz">("surahs");
  const [filter, setFilter] = useState("");
  const [pageInput, setPageInput] = useState("");
  const [pageError, setPageError] = useState(false);
  // The contents are rendered once the drawer is first opened: every exported page carries only
  // the button and an empty panel.
  const [opened, setOpened] = useState(false);
  const hafsPlace = usePlace(index);
  const riwaya = useRiwaya();
  const [rnav, setRnav] = useState<RiwayaNav | null>(null);
  const nav = riwaya !== "hafs" && rnav?.riwaya === riwaya ? rnav : null;
  // On a riwaya's page (/riwaya/?r=…&p=…), read when the drawer opens.
  const [riwayaPage, setRiwayaPage] = useState<{ riwaya: string; page: number } | null>(null);
  const place = nav ? riwayaPlace(nav, riwayaPage?.riwaya === riwaya ? riwayaPage.page : undefined) : hafsPlace;

  const load = () => {
    loadIndex().then(
      (i) => {
        setIndex(i);
        setFailed(false);
      },
      () => setFailed(true),
    );
  };

  const close = () => drawer.current?.hidePopover();

  // On opening: show where the reader is (the current surah or juz in view).
  useEffect(() => {
    const el = drawer.current;
    if (!el) return;
    const onToggle = (e: Event) => {
      if ((e as ToggleEvent).newState !== "open") return;
      setOpened(true);
      loadIndex().then(setIndex, () => setFailed(true));
      const q = new URLSearchParams(location.search);
      setRiwayaPage(/\/riwaya\/?$/.test(location.pathname) && q.get("r") ? { riwaya: q.get("r")!, page: Number(q.get("p") ?? 1) } : null);
      requestAnimationFrame(() => el.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "center" }));
    };
    el.addEventListener("toggle", onToggle);
    return () => el.removeEventListener("toggle", onToggle);
  }, []);
  // The chosen riwaya's own mushaf.
  useEffect(() => {
    if (!opened || riwaya === "hafs") return;
    let live = true;
    loadData<RiwayaNav>(riwayaNavFile(riwaya)).then((r) => live && r.ok && setRnav(r.data));
    return () => {
      live = false;
    };
  }, [opened, riwaya]);

  // The index arrived while open: scroll to the current place then.
  useEffect(() => {
    if (opened && index && drawer.current?.matches(":popover-open")) {
      drawer.current.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "center" });
    }
  }, [opened, index, tab]);

  const goToPage = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(normalizeQuery(pageInput));
    if (!Number.isInteger(n) || n < 1 || n > PAGES) {
      setPageError(true);
      return;
    }
    setPageError(false);
    setPageInput("");
    close();
    router.push(nav ? riwayaHref(nav.riwaya, n) : `/page/${n}`);
  };

  // Surahs matching the filter: by number, or by name (letter variants and «ال» ignored).
  const matches = surahMatcher(filter);
  const surahs = (index?.surahs ?? [])
    .map((s, i) => ({ id: i + 1, name: s[0], ayahs: nav ? nav.ayahs[i] : s[1], meccan: s[2] === 1, page: nav ? nav.surahs[i] : s[3] }))
    .filter((s) => matches(s.id, s.name));

  const surahName = (id: number) => index?.surahs[id - 1][0] ?? "";
  const perJuz = nav ? nav.parts * 2 : 8; // parts of a hizb in a juz
  const currentJuz = place.quarter ? Math.ceil(place.quarter / perJuz) : undefined;

  const tabBtn = (id: typeof tab, label: string) => (
    <button
      role="tab"
      aria-selected={tab === id}
      aria-controls={`nav-${id}`}
      onClick={() => setTab(id)}
      className={`rounded-lg py-1.5 text-sm ${tab === id ? "bg-surface shadow font-bold" : "text-muted"}`}
    >
      {label}
    </button>
  );

  return (
    <>
      <button
        popoverTarget={DRAWER_ID}
        aria-label="الفهرس: السور والأجزاء والصفحات"
        title="الفهرس"
        onPointerEnter={load}
        onFocus={load}
        className="size-9 -ms-1 grid place-items-center rounded-lg text-muted hover:text-foreground hover:bg-accent-soft shrink-0"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
        </svg>
      </button>
      <div
        id={DRAWER_ID}
        ref={drawer}
        popover="auto"
        role="dialog"
        aria-label="الفهرس"
        className="nav-drawer bg-surface text-foreground border-border"
        // A tap on a link goes there: close the drawer.
        onClick={(e) => {
          if ((e.target as Element).closest("a")) close();
        }}
      >
        <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
          <p className="font-bold text-lg">الفهرس</p>
          <button
            popoverTarget={DRAWER_ID}
            popoverTargetAction="hide"
            aria-label="إغلاق"
            className="size-9 grid place-items-center rounded-lg text-muted hover:text-foreground hover:bg-accent-soft"
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {opened && (
          <>
            <form onSubmit={goToPage} className="px-4 pb-3">
              <label htmlFor="nav-page" className="block text-sm font-bold mb-1.5">
                الانتقال إلى صفحة
              </label>
              <div className="flex gap-2">
                <input
                  id="nav-page"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={pageInput}
                  onChange={(e) => {
                    setPageInput(e.target.value);
                    setPageError(false);
                  }}
                  placeholder={`١ – ${arNum(PAGES)}`}
                  aria-invalid={pageError}
                  aria-describedby={pageError ? "nav-page-error" : undefined}
                  className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-accent aria-invalid:border-[var(--warn)]"
                />
                <button type="submit" className="rounded-lg bg-accent px-4 text-sm font-bold text-surface hover:opacity-90">
                  انتقل
                </button>
              </div>
              {pageError && (
                <p id="nav-page-error" className="mt-1 text-xs text-[var(--warn)]">
                  اكتب رقم صفحة من ١ إلى {arNum(PAGES)}
                </p>
              )}
              {place.page && <p className="mt-1 text-xs text-muted">أنت في الصفحة {arNum(place.page)}</p>}
            </form>

            <div className="px-4">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-background p-1" role="tablist" aria-label="الفهرس">
                {tabBtn("surahs", "السور")}
                {tabBtn("juz", "الأجزاء والأحزاب")}
              </div>
            </div>

            <div className="nav-drawer-list mt-2 px-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {!index ? (
                <p className="p-4 text-center text-sm text-muted">
                  {failed ? (
                    <>
                      تعذّر تحميل الفهرس.{" "}
                      <button className="text-accent underline" onClick={load}>
                        إعادة المحاولة
                      </button>
                    </>
                  ) : (
                    "جارٍ التحميل…"
                  )}
                </p>
              ) : tab === "surahs" ? (
                <div id="nav-surahs" role="tabpanel">
                  <div className="sticky top-0 z-10 bg-surface px-2 pb-2">
                    <input
                      type="search"
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                      placeholder="اسم السورة أو رقمها"
                      aria-label="تصفية السور"
                      className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-accent"
                    />
                  </div>
                  {surahs.length === 0 && <p className="p-4 text-center text-sm text-muted">لا توجد سورة بهذا الاسم</p>}
                  <ul>
                    {surahs.map((s) => (
                      <li key={s.id}>
                        <Link
                          href={nav ? riwayaHref(nav.riwaya, s.page, surahAnchor(s.id)) : surahHref(s.id, s.page)}
                          aria-current={place.surah === s.id}
                          className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-accent-soft aria-[current=true]:bg-accent-soft"
                        >
                          <span className="grid place-items-center size-8 shrink-0 rounded-lg bg-accent-soft text-accent text-xs font-bold">
                            {arNum(s.id)}
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="block font-bold truncate">سورة {s.name}</span>
                            <span className="block text-xs text-muted">
                              {s.meccan ? "مكية" : "مدنية"} · {arNum(s.ayahs)} آية
                            </span>
                          </span>
                          <span className="text-xs text-muted tabular-nums">ص {arNum(s.page)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div id="nav-juz" role="tabpanel">
                  {nav && <RiwayaJuzList nav={nav} current={place.quarter} currentJuz={currentJuz} />}
                  {!nav && Array.from({ length: 30 }, (_, j) => {
                    const juz = j + 1;
                    const quarters = index.quarters.slice(j * 8, j * 8 + 8);
                    const [surah, ayah, page] = quarters[0];
                    return (
                      <details key={juz} open={juz === currentJuz} className="nav-juz rounded-lg">
                        <summary
                          aria-current={juz === currentJuz}
                          className="flex cursor-pointer list-none items-center gap-3 rounded-lg px-2 py-2 hover:bg-accent-soft aria-[current=true]:bg-accent-soft"
                        >
                          <span className="grid place-items-center size-8 shrink-0 rounded-lg bg-accent-soft text-accent text-xs font-bold">
                            {arNum(juz)}
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="block font-bold">الجزء {arNum(juz)}</span>
                            <span className="block text-xs text-muted truncate">
                              {surahName(surah)} {arNum(ayah)} · ص {arNum(page)}
                            </span>
                          </span>
                          <Chevron />
                        </summary>
                        <ul className="ms-7 border-s border-border ps-2 pb-1">
                          {quarters.map(([s, a, p], k) => {
                            const quarter = j * 8 + k + 1;
                            return (
                              <li key={quarter}>
                                <Link
                                  href={ayahHref(s, a, p)}
                                  aria-current={quarter === place.quarter}
                                  className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-accent-soft aria-[current=true]:bg-accent-soft aria-[current=true]:font-bold"
                                >
                                  <span className="flex-1 min-w-0 truncate">
                                    {hizbLabel(quarter)}
                                    <span className="text-muted">
                                      {" "}
                                      · {surahName(s)} {arNum(a)}
                                    </span>
                                  </span>
                                  <span className="text-xs text-muted tabular-nums">ص {arNum(p)}</span>
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      </details>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}

/** Where the reader is in a riwaya's mushaf: its page, the surah and the part of a hizb it is in. */
function riwayaPlace(nav: RiwayaNav, page: number | undefined) {
  if (!page) return {};
  return {
    page,
    surah: nav.surahs.findLastIndex((p) => p <= page) + 1,
    quarter: nav.part.findLastIndex((p) => p <= page) + 1,
  };
}

/** The juz of a riwaya's mushaf with their parts of a hizb (quarters, or eighths), by page. */
function RiwayaJuzList({ nav, current, currentJuz }: { nav: RiwayaNav; current?: number; currentJuz?: number }) {
  const perJuz = nav.parts * 2;
  return Array.from({ length: 30 }, (_, j) => {
    const juz = j + 1;
    const parts = nav.part.slice(j * perJuz, j * perJuz + perJuz);
    return (
      <details key={juz} open={juz === currentJuz} className="nav-juz rounded-lg">
        <summary
          aria-current={juz === currentJuz}
          className="flex cursor-pointer list-none items-center gap-3 rounded-lg px-2 py-2 hover:bg-accent-soft aria-[current=true]:bg-accent-soft"
        >
          <span className="grid place-items-center size-8 shrink-0 rounded-lg bg-accent-soft text-accent text-xs font-bold">{arNum(juz)}</span>
          <span className="flex-1 min-w-0">
            <span className="block font-bold">الجزء {arNum(juz)}</span>
            <span className="block text-xs text-muted truncate">ص {arNum(nav.juz[j])}</span>
          </span>
          <Chevron />
        </summary>
        <ul className="ms-7 border-s border-border ps-2 pb-1">
          {parts.map((p, k) => {
            const part = j * perJuz + k + 1;
            return (
              <li key={part}>
                <Link
                  href={riwayaHref(nav.riwaya, p)}
                  aria-current={part === current}
                  className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-accent-soft aria-[current=true]:bg-accent-soft aria-[current=true]:font-bold"
                >
                  <span className="flex-1 min-w-0 truncate">{partLabel(part, nav.parts, arNum)}</span>
                  <span className="text-xs text-muted tabular-nums">ص {arNum(p)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </details>
    );
  });
}
