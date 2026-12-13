"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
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

/** "Continue reading" card for the home page. */
export function ContinueReading() {
  const raw = useSyncExternalStore(subscribePrefs, () => readPref(LAST_READ_KEY), () => null);
  const last = parse(raw);
  if (!last) return null;
  return (
    <Link
      href={last.href}
      className="flex items-center justify-between gap-3 rounded-2xl bg-accent text-surface px-5 py-4 hover:opacity-95"
    >
      <span>
        <span className="block text-xs opacity-80">متابعة القراءة</span>
        <span className="block font-bold">{last.label}</span>
      </span>
      <span aria-hidden className="text-2xl">←</span>
    </Link>
  );
}
