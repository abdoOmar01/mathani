"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { SECTIONS, parseFolded, type SectionId } from "@/lib/ayah-sections";
import { readPref, subscribePrefs, writePref } from "@/lib/prefs";

/** The ids of the ayah page's sections the reader has folded, kept for every ayah. */
export const FOLDED_KEY = "ayah-sections-folded";

/** Tells <SectionBar> which section goToSection went to (a CustomEvent on window, its id in `detail`). */
export const SECTION_PICKED = "ayah-section-picked";

/** Opens a section (if folded) and scrolls to it: the ayah page's chips (SectionBar). */
export function goToSection(id: string, glide = true) {
  const rest = parseFolded(readPref(FOLDED_KEY));
  if (rest.includes(id)) writePref(FOLDED_KEY, JSON.stringify(rest.filter((x) => x !== id)));
  // After React has opened it.
  requestAnimationFrame(() => {
    const el = document.getElementById(`sec-${id}`);
    if (!el) return;
    const smooth = glide && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
    el.querySelector<HTMLElement>("summary")?.focus({ preventScroll: true });
    window.dispatchEvent(new CustomEvent(SECTION_PICKED, { detail: id }));
  });
}

/** How long the sections above the one a link led to may still be loading (ms). */
const SETTLE_MS = 3000;
const TOUCHED = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/**
 * Opens the section a link names (/ayah/?s=2&a=255#tafsir). Those above it load their own data and push it
 * down as they do, so it is kept in place until they have, or the reader does anything. Returns what lets go of it.
 */
export function landOnSection(id: string): () => void {
  goToSection(id, false);
  const el = document.getElementById(`sec-${id}`);
  const page = el?.closest("article");
  if (!el || !page) return () => {};
  const observer = new ResizeObserver(() => el.scrollIntoView({ block: "start" }));
  observer.observe(page);
  const stop = () => {
    observer.disconnect();
    clearTimeout(timer);
    for (const type of TOUCHED) window.removeEventListener(type, stop);
  };
  const timer = setTimeout(stop, SETTLE_MS);
  for (const type of TOUCHED) window.addEventListener(type, stop, { passive: true });
  return stop;
}

/**
 * A section of the ayah page that the reader can fold by its heading. Folding one folds it on every
 * ayah page (the choice is saved on the device), so a section nobody reads stays out of the way: what is in
 * it is not rendered, nor its data loaded, until it is opened. Some start folded (FOLDED_AT_FIRST).
 */
export function AyahSection({ id, children }: { id: SectionId; children: ReactNode }) {
  const title = SECTIONS.find((s) => s.id === id)!.title;
  const raw = useSyncExternalStore(subscribePrefs, () => readPref(FOLDED_KEY), () => null);
  const open = !parseFolded(raw).includes(id);

  const toggle = (nowOpen: boolean) => {
    if (nowOpen === open) return; // also fired when React sets `open` itself
    const rest = parseFolded(readPref(FOLDED_KEY)).filter((x) => x !== id);
    writePref(FOLDED_KEY, JSON.stringify(nowOpen ? rest : [...rest, id]));
  };

  return (
    <details id={`sec-${id}`} open={open} onToggle={(e) => toggle(e.currentTarget.open)} className="ayah-section group">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg py-1 [&::-webkit-details-marker]:hidden">
        <h2 className="text-lg font-bold">{title}</h2>
        <span className="flex items-center gap-1 text-xs text-muted">
          <span className="group-open:hidden">إظهار</span>
          <span className="hidden group-open:inline">إخفاء</span>
          <svg
            viewBox="0 0 24 24"
            className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden
          >
            <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </summary>
      <div className="mt-2">{open && children}</div>
    </details>
  );
}
