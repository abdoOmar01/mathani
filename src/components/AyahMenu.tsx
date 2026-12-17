"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { markSaved } from "@/components/AyahActions";
import { AyahActionButtons } from "@/components/AyahActionButtons";
import { arNum, ayahAnchor, ayahInfoHref } from "@/lib/quran-text";

const GAP = 6;
const MARGIN = 8;

// When the menu last closed: a tap outside it closes it, and that tap is not also a tap on the page
// (ReaderChrome would show or hide the bars).
let closedAt = -Infinity;
export const ayahMenuJustClosed = () => performance.now() - closedAt < 500;

interface Open {
  id: number; // ayahs.id: the ayahs view's copy of the text is #t{id}
  surah: number;
  ayah: number;
  name: string;
  page: number;
  anchor: DOMRect;
  keyboard: boolean;
}

/**
 * The ayah menu of the mushaf page view: a tap on an ayah's end sign (a link to its tafsir page,
 * rendered by AyahText with `menu`) opens a small menu by the sign instead, with the tafsir, save,
 * copy and share. The link still works as a link (a new tab, a middle click, before the page's
 * scripts have loaded). The buttons are the usual data-ayah-action buttons, handled by
 * AyahActionsHandler; the text they copy is the ayah's row in the ayahs view (in the page, hidden).
 */
export function AyahMenu() {
  const [open, setOpen] = useState<Open | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Capture phase, before <Link> navigates (it skips a click whose default was prevented).
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const link = (e.target as Element).closest?.<HTMLAnchorElement>("a[data-ayah-menu]");
      if (!link) return;
      const at = /^s(\d+)a(\d+)$/.exec(link.closest<HTMLElement>("[data-anchor]")?.dataset.anchor ?? "");
      const page = Number(link.closest<HTMLElement>("[data-page]")?.dataset.page);
      if (!at || !page) return;
      e.preventDefault();
      setOpen({
        id: Number(link.dataset.ayahMenu),
        surah: Number(at[1]),
        ayah: Number(at[2]),
        name: link.dataset.name ?? "",
        page,
        anchor: link.getBoundingClientRect(),
        keyboard: e.detail === 0, // Enter on the focused link
      });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // Show it, by the sign (below it, or above when there's no room), kept on screen.
  useLayoutEffect(() => {
    const el = box.current;
    if (!open || !el) return;
    if (!el.matches(":popover-open")) el.showPopover();
    const { width, height } = el.getBoundingClientRect();
    const a = open.anchor;
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const below = a.bottom + GAP;
    el.style.left = `${Math.min(Math.max(a.left + a.width / 2 - width / 2, MARGIN), vw - width - MARGIN)}px`;
    el.style.top = `${below + height <= vh - MARGIN ? below : Math.max(a.top - GAP - height, MARGIN)}px`;
    markSaved(); // this menu's bookmark button exists only now
    if (open.keyboard) el.querySelector<HTMLElement>("a, button")?.focus();
    // Placed for where the sign was: closed when the page moves.
    const close = () => el.hidePopover();
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  if (!open) return null;
  const { surah, ayah, name } = open;
  const label = `سورة ${name} · الآية ${arNum(ayah)}`;
  const tafsir = ayahInfoHref(surah, ayah);
  const hide = () => box.current?.hidePopover();

  return (
    <div
      ref={box}
      popover="auto"
      role="dialog"
      aria-label={label}
      className="ayah-menu"
      onBeforeToggle={(e) => {
        if (e.newState === "closed") closedAt = performance.now();
      }}
      onToggle={(e) => {
        if (e.newState === "closed") setOpen(null);
      }}
      onClick={(e) => {
        // A tap on the backdrop (the popover itself, not its contents), or an action chosen.
        if (e.target === e.currentTarget || (e.target as Element).closest("a, button")) hide();
      }}
    >
      <div className="ayah-menu-body">
        <p className="px-1 pb-1 text-xs text-muted">{label}</p>
        <Link href={tafsir} className="block rounded-lg bg-accent-soft px-3 py-2 text-sm font-bold text-accent hover:underline">
          التفسير وعلوم الآية
        </Link>
        <div className="mt-2 flex flex-wrap gap-1.5 text-xs text-muted">
          <AyahActionButtons
            target={`t${open.id}`}
            refLabel={`${name}: ${arNum(ayah)}`}
            href={tafsir}
            bookmark={{ key: `${surah}:${ayah}`, label, href: `/page/${open.page}#${ayahAnchor(surah, ayah)}` }}
          />
        </div>
      </div>
    </div>
  );
}
