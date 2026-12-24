"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { barTop } from "@/components/AudioPlayer";
import { repeatAyahs } from "@/components/PlayOptions";
import { copyOrShare } from "@/components/AyahActions";
import { endSwipe } from "@/components/PageTurn";
import { ayahParts, cleanText, plainSelection, quranSelection, selectionText } from "@/lib/ayah-dom";
import { load, peek, riwayaHref, type DataMeta } from "@/lib/ayah-data";
import { playOnly, preparePlay } from "@/lib/player";
import { ayahHref, ayahInfoHref, quotation, rangeLabel, tafsirHref } from "@/lib/quran-text";
import { getReaderPage, subscribeReaderPage } from "@/lib/reader-page";
import { hasAudio } from "@/lib/reciters";

/**
 * What the reader has selected: ayahs of the mushaf page, picked whole (a long press, or «تحديد» in the
 * ayah's menu, then a tap on another), or words selected with the mouse, with where they are on the
 * document (`top`, `bottom`, `middle`).
 */
type Selected = { from: string; to: string } & (
  | { kind: "ayahs"; keyboard?: boolean }
  | { kind: "words"; text: string; several: boolean; top: number; bottom: number; middle: number }
);

const META = "/data/meta.json";

let selected: Selected | null = null;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
function select(next: Selected | null) {
  if (next === selected) return;
  selected = next;
  // Its bar is where the phone's other bars are, and the toast above it (globals.css).
  document.documentElement.toggleAttribute("data-selecting", next?.kind === "ayahs");
  listeners.forEach((fn) => fn());
  // The surahs' names, for a riwaya's ayah whose end is on the next page (see nameOf).
  if (next && !peek(META)) void load(META).then(() => selected === next && select({ ...next }));
}
const clear = () => select(null);

/** Picks an ayah of the mushaf page on screen, as a long press does (AyahMenu). */
export function selectAyah(anchor: string, keyboard: boolean) {
  getSelection()?.removeAllRanges();
  select({ kind: "ayahs", from: anchor, to: anchor, keyboard });
}

const PAGE = ".view-page";
const isAyah = (anchor: string | undefined): anchor is string => /^s\d+a\d+$/.test(anchor ?? "");
const numbers = (anchor: string) => anchor.slice(1).split("a").map(Number) as [surah: number, ayah: number];

/** The name of an ayah's surah: its end sign has it. */
const nameOf = (anchor: string) =>
  document.querySelector<HTMLElement>(`[data-anchor="${anchor}"] a[data-name]`)?.dataset.name ??
  peek<DataMeta>(META)?.surahs[numbers(anchor)[0] - 1]?.name ??
  "";

/** The ayahs of the mushaf page on screen, in order. */
const pageAnchors = () => [
  ...new Set([...document.querySelectorAll<HTMLElement>(`${PAGE} [data-anchor]`)].map((el) => el.dataset.anchor).filter(isAyah)),
];
const between = (from: string, to: string) => {
  const all = pageAnchors();
  return all.slice(all.indexOf(from), all.indexOf(to) + 1);
};

/** The ayah under a finger on the mushaf page: between two words or lines, the nearest. */
function ayahUnder(target: EventTarget | null, x: number, y: number): string | null {
  const el = target as Element | null;
  const own = el?.closest?.<HTMLElement>(`${PAGE} [data-anchor]`)?.dataset.anchor;
  if (own) return isAyah(own) ? own : null; // a surah's name is none
  const line = el?.closest?.(`${PAGE} .mushaf-line`);
  let nearest: string | null = null;
  let least = Infinity;
  for (const part of line?.querySelectorAll<HTMLElement>("[data-anchor]") ?? []) {
    for (const r of part.getClientRects()) {
      const away = Math.max(r.left - x, x - r.right, 0) + Math.max(r.top - y, y - r.bottom, 0);
      if (away < least && isAyah(part.dataset.anchor)) [least, nearest] = [away, part.dataset.anchor];
    }
  }
  return nearest;
}

/** How long a finger rests on an ayah to pick it (ms): under the browser's own long press, about 500. */
const PRESS_MS = 450;
/** How far it may slip meanwhile. */
const PRESS_PX = 10;
/** Where a finger is the pointer, the mushaf page's text is picked by ayah (user-select in globals.css). */
const byFinger = () => matchMedia("(pointer: coarse)").matches;

/** The long press, and the taps on the page while ayahs are picked. Returns what undoes it. */
function listenForPresses() {
  let press: { x: number; y: number; id: number; timer: ReturnType<typeof setTimeout> } | null = null;
  /** The press being made has picked its ayah: the click it may end in is not one. */
  let picked = false;
  const drop = () => {
    if (press) clearTimeout(press.timer);
    press = null;
  };
  const onDown = (e: PointerEvent) => {
    drop();
    picked = false;
    if (!e.isPrimary || e.button !== 0 || !byFinger()) return;
    const ayah = ayahUnder(e.target, e.clientX, e.clientY);
    if (!ayah) return;
    const pick = () => {
      drop();
      endSwipe();
      picked = true;
      selectAyah(ayah, false);
      navigator.vibrate?.(10);
    };
    press = { x: e.clientX, y: e.clientY, id: e.pointerId, timer: setTimeout(pick, PRESS_MS) };
  };
  const onMove = (e: PointerEvent) => {
    if (press?.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > PRESS_PX) drop();
  };
  const onTouch = (e: TouchEvent) => {
    if (e.touches.length > 1) drop(); // zooming
  };
  const onPage = (e: Event) => !!(e.target as Element).closest?.(PAGE);
  const onMenu = (e: Event) => {
    if (byFinger() && onPage(e)) e.preventDefault();
  };
  // While ayahs are picked, what is on the page is not itself: a word's meaning, a pause mark, a link.
  const busy = (e: MouseEvent) => onPage(e) && (picked || selected?.kind === "ayahs") && !getSelection()?.toString();
  const onMouseDown = (e: MouseEvent) => {
    if (byFinger() && busy(e)) e.preventDefault(); // no focus, which would open a mark's explanation
  };
  const onClick = (e: MouseEvent) => {
    if (selected?.kind === "ayahs" && !busy(e) && (e.target as Element).closest?.("main")) {
      if (!(e.target as Element).closest("a, button")) e.stopPropagation(); // it only lets go
      return clear();
    }
    if (!busy(e)) return;
    e.preventDefault();
    e.stopPropagation();
    if (picked) return void (picked = false);
    const at = ayahUnder(e.target, e.clientX, e.clientY);
    if (!at || selected?.kind !== "ayahs") return clear();
    const { from, to } = selected;
    const all = pageAnchors();
    // Before the ayahs picked: they begin there. After them, or within: they end there.
    if (all.indexOf(at) < all.indexOf(from)) select({ kind: "ayahs", from: at, to });
    else if (at === from && at === to) clear();
    else select({ kind: "ayahs", from, to: at });
  };
  // On the window, first of all: before links, the ayah's menu and the reader's bars.
  const on = { capture: true } as const;
  window.addEventListener("pointerdown", onDown, on);
  window.addEventListener("pointermove", onMove, on);
  window.addEventListener("pointerup", drop, on);
  window.addEventListener("pointercancel", drop, on);
  window.addEventListener("touchstart", onTouch, { capture: true, passive: true });
  window.addEventListener("scroll", drop, on);
  window.addEventListener("contextmenu", onMenu, on);
  window.addEventListener("mousedown", onMouseDown, on);
  window.addEventListener("click", onClick, on);
  return () => {
    drop();
    window.removeEventListener("pointerdown", onDown, on);
    window.removeEventListener("pointermove", onMove, on);
    window.removeEventListener("pointerup", drop, on);
    window.removeEventListener("pointercancel", drop, on);
    window.removeEventListener("touchstart", onTouch, on);
    window.removeEventListener("scroll", drop, on);
    window.removeEventListener("contextmenu", onMenu, on);
    window.removeEventListener("mousedown", onMouseDown, on);
    window.removeEventListener("click", onClick, on);
  };
}

const inField = (el: EventTarget | null) => !!(el as Element | null)?.closest?.("input, textarea, [contenteditable]");

/** The words selected with a mouse or the keyboard, and what is copied of them. */
function listenForSelection() {
  /** Shows the bar for the words selected, once they are. */
  const show = () => {
    const s = quranSelection();
    if (!s?.anchors.length) return;
    const several = s.anchors.length > 1;
    const { top, bottom, left, width } = s.range.getBoundingClientRect();
    select({
      kind: "words",
      from: s.anchors[0],
      to: s.anchors.at(-1)!,
      text: selectionText(s, several),
      several,
      top: top + scrollY,
      bottom: bottom + scrollY,
      middle: left + width / 2,
    });
  };
  const onUp = (e: PointerEvent) => {
    // A finger's selection has the phone's own menu. After the click, which may drop a selection.
    if (e.pointerType !== "touch" && !(e.target as Element).closest?.(".selection-bar")) setTimeout(show);
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.shiftKey && e.key.startsWith("Arrow") && !inField(e.target)) show();
  };
  const onChange = () => {
    if (selected?.kind === "words" && getSelection()?.isCollapsed) clear();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !selected || document.querySelector(":popover-open")) return;
    e.stopPropagation(); // this only: not the reader's bars too
    getSelection()?.removeAllRanges();
    clear();
  };
  // Tanzil's text, whatever the font shows, and the ayahs' numbers, which are drawn by CSS.
  const onCopy = (e: ClipboardEvent) => {
    if (e.defaultPrevented || !e.clipboardData || inField(e.target) || getSelection()?.isCollapsed) return;
    const s = quranSelection();
    if (!s && !document.querySelector(".qf-hafs")) return;
    e.clipboardData.setData("text/plain", s ? selectionText(s, true) : plainSelection());
    e.preventDefault();
  };
  document.addEventListener("pointerup", onUp);
  document.addEventListener("keyup", onKeyUp);
  document.addEventListener("selectionchange", onChange);
  window.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("copy", onCopy);
  return () => {
    document.removeEventListener("pointerup", onUp);
    document.removeEventListener("keyup", onKeyUp);
    document.removeEventListener("selectionchange", onChange);
    window.removeEventListener("keydown", onKeyDown, true);
    document.removeEventListener("copy", onCopy);
  };
}

const icon = (d: string, filled = false) => (
  <svg viewBox="0 0 24 24" className="size-5" fill={filled ? "currentColor" : "none"} stroke={filled ? "none" : "currentColor"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

/**
 * What to do with the Quran's text selected: copy it with its reference, share it, listen to its ayahs
 * alone, open the ayah's tafsir. On a phone's mushaf page a long press picks the ayah, and a tap on another
 * the ayahs up to it, with the bar at the bottom of the screen; the words selected with a mouse have it
 * beside them. In the ayahs view a phone's own selection is left as it is. Whatever is selected, and
 * however it is copied, the text copied is Tanzil's.
 */
export function SelectionBar() {
  const now = useSyncExternalStore(subscribe, () => selected, () => null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stop = [listenForPresses(), listenForSelection(), subscribeReaderPage(clear)];
    // Another view of the page: the ayahs picked are not in it.
    const view = new MutationObserver(clear);
    view.observe(document.documentElement, { attributeFilter: ["data-view", "data-riwaya"] });
    return () => {
      stop.forEach((fn) => fn());
      view.disconnect();
    };
  }, []);

  // Beside the words, above them if there is room under the header.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !now) return;
    if (now.kind === "ayahs") {
      if (now.keyboard) el.querySelector<HTMLElement>("button")?.focus();
      // An ayah under the bar comes above it.
      const under = (ayahParts(now.to).at(-1)?.getBoundingClientRect().bottom ?? 0) + 8 - el.getBoundingClientRect().top;
      if (under > 0) scrollBy({ top: under, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      return;
    }
    const { width, height } = el.getBoundingClientRect();
    const above = now.top - height - 8;
    const lowest = scrollY + barTop() - height - 16;
    el.style.top = `${above > scrollY + 64 ? above : Math.min(now.bottom + 8, lowest)}px`;
    el.style.left = `${Math.min(Math.max(now.middle - width / 2, 8), document.documentElement.clientWidth - width - 8)}px`;
  }, [now]);

  if (!now) return null;
  const page = getReaderPage();
  const riwaya = page?.first.riwaya ?? "hafs";
  const [surah, ayah] = numbers(now.from);
  const [lastSurah, lastAyah] = numbers(now.to);
  const label = rangeLabel({ surah: nameOf(now.from), ayah }, { surah: nameOf(now.to), ayah: lastAyah });
  // Another riwaya's ayah may be another number in Hafs's count, which the tafsirs go by.
  const hafs = riwaya === "hafs" ? now.from.slice(1).replace("a", ":") : document.querySelector<HTMLElement>(`[data-anchor="${now.from}"] a[data-hafs]`)?.dataset.hafs;
  const hafsAyah = hafs ? (hafs.split(":").map(Number) as [number, number]) : null;

  const run = (share: boolean) => {
    const anchors = now.kind === "ayahs" ? between(now.from, now.to) : [];
    const several = now.kind === "words" ? now.several : anchors.length > 1;
    const text = now.kind === "words" ? now.text : anchors.map((a) => ayahParts(a).map((el) => cleanText(el, { numbers: several })).join(" ")).join(" ");
    const naming = document.querySelector<HTMLElement>(`[data-reader="${riwaya}"] .riwaya-text[data-name]`)?.dataset.name;
    const place = !page ? null : riwaya === "hafs" ? ayahHref(surah, ayah, page.page) : riwayaHref(riwaya, page.page, now.from);
    const href = several || !hafsAyah ? place : ayahInfoHref(...hafsAyah);
    if (href) void copyOrShare(share, { text: quotation(text, label, { several, riwaya: naming }), title: label, href, several });
  };

  const button = (text: string, svg: ReactNode, onClick: () => void) => (
    <button type="button" className="selection-action" onClick={onClick}>
      {svg}
      {text}
    </button>
  );
  return (
    <div
      ref={box}
      role="toolbar"
      aria-label="النص المحدد"
      className="selection-bar"
      data-kind={now.kind}
      onMouseDown={(e) => e.preventDefault()} // the words stay selected
    >
      {/* The ayahs picked, marked by their anchors, as the one being recited is (AudioPlayer). */}
      {now.kind === "ayahs" && (
        <>
          <style>{`${between(now.from, now.to).map((a) => `:root .view-page [data-anchor="${a}"]`).join()}{background-color:var(--selected);border-radius:.375rem}`}</style>
          <div className="flex items-center justify-between gap-2 ps-2">
            <p className="min-w-0 truncate text-sm font-bold" aria-live="polite">
              {label}
              <span className="ms-2 text-xs font-normal text-muted">{now.from === now.to && "اضغط على آية أخرى لتحديد ما بينهما"}</span>
            </p>
            <button type="button" className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-accent-soft" onClick={clear} aria-label="إلغاء التحديد">
              {icon("m6 6 12 12M18 6 6 18")}
            </button>
          </div>
        </>
      )}
      <div className="selection-actions">
        {button("نسخ", icon("M9 9h11v11H9zM5 15H4V4h11v1"), () => run(false))}
        {button("مشاركة", icon("M12 15V4m0 0L8 8m4-4 4 4M5 12v8h14v-8"), () => run(true))}
        {hasAudio(riwaya) &&
          button("استماع", icon("M8 5v14l11-7z", true), () => {
            preparePlay(riwaya);
            void playOnly({ from: { riwaya, surah, ayah }, to: { riwaya, surah: lastSurah, ayah: lastAyah } });
            clear();
          })}
        {hasAudio(riwaya) &&
          button("تكرار", icon("M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4"), () => {
            repeatAyahs({ riwaya, surah, ayah }, { riwaya, surah: lastSurah, ayah: lastAyah });
            clear();
          })}
        {hafsAyah && (
          <Link href={tafsirHref(...hafsAyah)} className="selection-action" onClick={clear}>
            {icon("M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14")}
            التفسير
          </Link>
        )}
      </div>
    </div>
  );
}
