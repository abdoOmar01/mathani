"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { arNum } from "@/lib/quran-text";
import { LAST_READ_KEY, readPref, subscribePrefs, writePref, type LastRead } from "@/lib/prefs";

const save = (r: LastRead) => writePref(LAST_READ_KEY, JSON.stringify(r));

/** Records a whole page (an ayah page, a mushaf page) as the reader's position. */
export function TrackReading({ href, label }: LastRead) {
  useEffect(() => save({ href, label }), [href, label]);
  return null;
}

/**
 * Records the top-most visible ayah of a list as the reader's position. Rows opt in with
 * `data-read-href` and `data-read-label`.
 */
export function TrackVisibleAyahs() {
  useEffect(() => {
    const rows = Array.from(document.querySelectorAll<HTMLElement>("[data-read-href]"));
    if (!rows.length) return;
    const visible = new Set<HTMLElement>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) visible.add(e.target as HTMLElement);
          else visible.delete(e.target as HTMLElement);
        }
        clearTimeout(timer);
        timer = setTimeout(() => {
          const top = rows.find((r) => visible.has(r));
          if (top) save({ href: top.dataset.readHref!, label: top.dataset.readLabel! });
        }, 800);
      },
      { rootMargin: "-56px 0px -50% 0px" }, // below the sticky header, upper half of the screen
    );
    rows.forEach((r) => observer.observe(r));
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, []);
  return null;
}

function parse(raw: string | null): LastRead | null {
  try {
    const r = raw ? JSON.parse(raw) : null;
    return r && typeof r.href === "string" && r.href.startsWith("/") && typeof r.label === "string" ? r : null;
  } catch {
    return null;
  }
}

const PAGES = 604;

/** "Continue reading" card for the home page, with how far into the mushaf the place is. */
export function ContinueReading() {
  const raw = useSyncExternalStore(subscribePrefs, () => readPref(LAST_READ_KEY), () => null);
  const last = parse(raw);
  if (!last) return null;
  const page = Number(/^\/page\/(\d+)/.exec(last.href)?.[1]);
  const progress = page >= 1 && page <= PAGES ? page / PAGES : null;
  return (
    <Link
      href={last.href}
      className="block rounded-2xl bg-accent text-surface px-5 py-4 hover:opacity-95"
    >
      <span className="flex items-center justify-between gap-3">
        <span>
          <span className="block text-xs opacity-80">متابعة القراءة</span>
          <span className="block font-bold">{last.label}</span>
        </span>
        <span aria-hidden className="text-2xl">←</span>
      </span>
      {progress !== null && (
        <span className="mt-3 flex items-center gap-3 text-xs opacity-90">
          <span
            role="progressbar"
            aria-label="الموضع في المصحف"
            aria-valuemin={1}
            aria-valuemax={PAGES}
            aria-valuenow={page}
            aria-valuetext={`الصفحة ${arNum(page)} من ${arNum(PAGES)}`}
            className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-surface/25"
          >
            <span className="absolute inset-y-0 start-0 rounded-full bg-surface" style={{ width: `${progress * 100}%` }} />
          </span>
          <span className="tabular-nums">
            {arNum(page)} / {arNum(PAGES)}
          </span>
        </span>
      )}
    </Link>
  );
}
