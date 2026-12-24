"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { markSaved } from "@/components/AyahActions";
import { AyahActionButtons } from "@/components/AyahActionButtons";
import { selectAyah } from "@/components/SelectionBar";
import { markPopupClosed, placePopover } from "@/lib/popover";
import { preparePlay } from "@/lib/player";
import { arNum, ayahAnchor, ayahInfoHref, tafsirHref } from "@/lib/quran-text";
import { parsePlayKey, playKey } from "@/lib/reciters";

interface Open {
  surah: number; // the Hafs ayah (its tafsir page)
  ayah: number;
  label: string;
  target: string; // the id of the text the copy and share buttons copy
  refLabel: string;
  bookmark: { key: string; label: string; href: string };
  play?: string; // what the listen button plays; none where the riwaya has no recording
  at: string; // its place on the page (data-anchor)
  anchor: DOMRect;
  keyboard: boolean;
}

/**
 * The ayah menu of the mushaf page view: a tap on an ayah's end sign (a link to its tafsir page,
 * rendered by AyahText with `menu`) opens a small menu by the sign instead, with the tafsir, listen,
 * save, copy and share. The link still works as a link (a new tab, a middle click, before the page's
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
      // In another riwaya's mushaf (RiwayaReader) the sign says which Hafs ayah it is (data-hafs), and
      // what to copy and save; in Hafs's, all follows from its place.
      const d = link.dataset;
      const [surah, ayah] = d.hafs ? d.hafs.split(":").map(Number) : [Number(at[1]), Number(at[2])];
      const name = d.name ?? "";
      const label = d.menuLabel ?? `سورة ${name} · الآية ${arNum(ayah)}`;
      const play = d.hafs ? d.play : playKey("hafs", surah, ayah);
      const recited = parsePlayKey(play);
      if (recited) preparePlay(recited.riwaya); // so that a tap on «استماع» starts at once
      setOpen({
        surah,
        ayah,
        label,
        target: d.target ?? `t${d.ayahMenu}`,
        refLabel: d.ref ?? `${name}: ${arNum(ayah)}`,
        bookmark: {
          key: d.bmKey ?? `${surah}:${ayah}`,
          label,
          href: d.bmHref ?? `/page/${page}#${ayahAnchor(surah, ayah)}`,
        },
        play,
        at: at[0],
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
    placePopover(el, open.anchor);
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
  const { surah, ayah, label } = open;
  const hide = () => box.current?.hidePopover();

  return (
    <div
      ref={box}
      popover="auto"
      role="dialog"
      aria-label={label}
      className="ayah-menu"
      onBeforeToggle={(e) => {
        if (e.newState === "closed") markPopupClosed();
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
        <Link href={tafsirHref(surah, ayah)} className="block rounded-lg bg-accent-soft px-3 py-2 text-sm font-bold text-accent hover:underline">
          التفسير وعلوم الآية
        </Link>
        <div className="mt-2 flex flex-wrap gap-1.5 text-xs text-muted">
          <AyahActionButtons target={open.target} refLabel={open.refLabel} href={ayahInfoHref(surah, ayah)} bookmark={open.bookmark} play={open.play} />
          {/* The way to several ayahs, also for those who do not know the long press, or cannot make it. */}
          <button
            type="button"
            className="rounded-full border border-border px-3 py-1 hover:border-accent hover:text-accent"
            onClick={() => selectAyah(open.at, open.keyboard)}
          >
            تحديد آيات
          </button>
        </div>
      </div>
    </div>
  );
}
