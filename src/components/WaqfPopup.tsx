"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useDataFile } from "@/components/NuzulSections";
import { WaqfGrades } from "@/components/WaqfGrades";
import { waqfFile, type DataMeta, type WaqfData } from "@/lib/ayah-data";
import { markPlace } from "@/lib/ayah-dom";
import { markPopupClosed, placePopover } from "@/lib/popover";
import { ayahInfoHref } from "@/lib/quran-text";

const MARK = ".waqf:not(.sajda-mark)";

interface Open {
  mark: HTMLElement;
  code: string;
  place: ReturnType<typeof markPlace>;
  keyboard: boolean;
}

/** The mark's name and its rule in the mushaf, then al-Ashmuni's grade for that place, if he gives one. */
function MarkInfo({ code, place, onAyahPage }: { code: string; place: Open["place"]; onAyahPage: boolean }) {
  // Not use(): offline, a surah whose file is not saved would be asked for again at every render.
  const meta = useDataFile<DataMeta>("/data/meta.json", true);
  const file = useDataFile<WaqfData>(waqfFile(place?.surah ?? 0), !!place);
  if (meta.status === "loading" || (place && file.status === "loading")) return <p className="text-xs text-muted">جارٍ التحميل…</p>;
  const type = meta.status === "done" ? meta.data.waqfTypes.find((w) => w.code === code) : undefined;
  const stop = file.status === "done" ? file.data.notes.flatMap(([stops]) => stops).find(([a, , to]) => a === place!.ayah && to === place!.word) : undefined;
  return (
    <>
      {type ? (
        <p className="text-sm leading-7">
          <strong>{type.name}</strong> — {type.rule}
        </p>
      ) : (
        <p className="text-xs text-muted">تعذر تحميل البيانات، تحقق من الاتصال.</p>
      )}
      {/* A saved copy of the meta file from before the book does not name it. */}
      {stop && meta.status === "done" && meta.data.waqfBook && (
        <div className="space-y-1 border-t border-border pt-2">
          <p className="text-xs text-muted">عند الأشموني في «{meta.data.waqfBook.title}»:</p>
          <WaqfGrades grades={stop[3]} conditional={!!stop[4]} />
        </div>
      )}
      {place && !onAyahPage && (
        <p className="text-xs">
          <Link href={ayahInfoHref(place.surah, place.ayah) + "#waqf"} className="text-accent hover:underline">
            {stop ? "السبب، وسائر وقوف الآية" : "وقوف الآية"}
          </Link>
        </p>
      )}
    </>
  );
}

/**
 * A tap on a pause mark in the text, or Enter on it, opens a small popup by it: what the mark means, and
 * al-Ashmuni's grade for stopping there, with a link to his reason on the ayah's page. The static pages
 * say nothing of this: the word is found in the text (markPlace), and the grade in the surah's data file.
 * (A mouse over the mark still shows <WaqfTooltip>.)
 */
export function WaqfPopup() {
  const [open, setOpen] = useState<Open | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const show = (target: Element, keyboard: boolean) => {
      const mark = target.closest?.<HTMLElement>(MARK);
      if (!mark) return false;
      setOpen({ mark, code: (mark.textContent ?? "").trim(), place: markPlace(mark), keyboard });
      return true;
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (getSelection()?.toString()) return; // selecting text
      show(e.target as Element, e.detail === 0);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "Enter" || e.key === " ") && show(e.target as Element, true)) e.preventDefault();
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
      document.querySelector<HTMLElement>(".waqf-popup")?.hidePopover();
    };
  }, [pathname]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!open || !el) return;
    if (!el.matches(":popover-open")) el.showPopover();
    const place = () => placePopover(el, open.mark.getBoundingClientRect());
    place();
    const grown = new ResizeObserver(place); // when its data has loaded
    grown.observe(el);
    if (open.keyboard) el.querySelector<HTMLElement>(".ayah-menu-body")?.focus();
    // Placed for where the mark was: closed when the page moves.
    const close = () => el.hidePopover();
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("resize", close);
    return () => {
      grown.disconnect();
      window.removeEventListener("scroll", close);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  if (!open) return null;
  return (
    <div
      ref={box}
      popover="auto"
      role="dialog"
      aria-label="علامة الوقف"
      className="ayah-menu waqf-popup"
      onBeforeToggle={(e) => {
        if (e.newState === "closed") markPopupClosed();
      }}
      onToggle={(e) => {
        if (e.newState !== "closed") return;
        // Back to the mark, for the keyboard (a popover shown from script does not do it).
        if (box.current?.contains(document.activeElement)) open.mark.focus();
        setOpen(null);
      }}
      onClick={(e) => {
        // A tap on the backdrop (the popover itself, not its contents), or the link followed.
        if (e.target === e.currentTarget || (e.target as Element).closest("a")) box.current?.hidePopover();
      }}
    >
      <div className="ayah-menu-body space-y-2 outline-none" tabIndex={-1}>
        <MarkInfo code={open.code} place={open.place} onAyahPage={/^\/ayah\/?$/.test(pathname)} />
      </div>
    </div>
  );
}
