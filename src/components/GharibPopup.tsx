"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { QuranWord } from "@/components/AyahText";
import { parseGharibKey, type GharibPopupData } from "@/lib/gharib";
import { placePopover } from "@/lib/popover";
import { SETTINGS_KEY, parseSettings, readPref, subscribePrefs } from "@/lib/prefs";
import { ayahInfoHref } from "@/lib/quran-text";

// When the popup last closed: the tap outside that closes it is not also a tap on the page
// (ReaderChrome would show or hide the bars).
let closedAt = -Infinity;
export const gharibPopupJustClosed = () => performance.now() - closedAt < 500;

const WORD = "[data-gh]";

/** The words of the open entries, shown as open (data-gh-open). */
let lit: HTMLElement[] = [];
function light(words: HTMLElement[]) {
  for (const w of lit) delete w.dataset.ghOpen;
  lit = words;
  for (const w of lit) w.dataset.ghOpen = "";
}

/** The entries of a page's GharibData blocks, parsed once per block. */
const parsed = new WeakMap<Element, GharibPopupData>();
function entry(key: string): [string, string] | undefined {
  for (const el of document.querySelectorAll("[data-gharib]")) {
    let data = parsed.get(el);
    if (!data) {
      try {
        data = JSON.parse(el.getAttribute("data-gharib") ?? "{}") as GharibPopupData;
      } catch {
        data = {};
      }
      parsed.set(el, data);
    }
    if (data[key]) return data[key];
  }
}

interface Open {
  keys: string[];
  word: HTMLElement;
  keyboard: boolean;
}

/**
 * The meaning of a غريب word (Settings.gharib, «تمييز الكلمات الغريبة»): the words AyahText marks
 * (<span class="gh" data-gh="2:2:1">) are underlined, and a tap or Enter on one opens a small popup
 * by it with the word and its meaning from «السراج» (from the page's GharibData), and a link to the
 * ayah's page. With the setting off the words are plain text and taps do what they always did.
 */
export function GharibPopup() {
  const [open, setOpen] = useState<Open | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const raw = useSyncExternalStore(subscribePrefs, () => readPref(SETTINGS_KEY), () => null);
  const on = parseSettings(raw).gharib;

  useEffect(() => {
    if (!on) return;
    const show = (word: HTMLElement, keyboard: boolean) => {
      const keys = (word.dataset.gh ?? "").split(" ").filter((k) => entry(k));
      if (!keys.length) return false;
      // Every word of the tapped entries, in the view the reader sees (both views are in the page).
      const scope = word.closest(".view-page, .view-ayahs, .q-hero") ?? document;
      light(
        [...scope.querySelectorAll<HTMLElement>(WORD)].filter((w) =>
          keys.some((k) => w.dataset.gh!.split(" ").includes(k)),
        ),
      );
      setOpen({ keys, word, keyboard });
      return true;
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (getSelection()?.toString()) return; // selecting text, not tapping a word
      const word = (e.target as Element).closest?.<HTMLElement>(WORD);
      if (word && show(word, e.detail === 0)) e.preventDefault();
    };
    const onKey = (e: KeyboardEvent) => {
      const word = (e.target as Element).closest?.<HTMLElement>(WORD);
      if (word && (e.key === "Enter" || e.key === " ") && show(word, true)) e.preventDefault();
    };
    // Words are focusable only while the setting is on, including words rendered later (the ayah
    // page loads its ayah after the first paint).
    const mark = () => {
      for (const w of document.querySelectorAll<HTMLElement>(`${WORD}:not([tabindex])`)) {
        w.tabIndex = 0;
        w.setAttribute("role", "button");
        w.setAttribute("aria-haspopup", "dialog");
      }
    };
    mark();
    const observer = new MutationObserver(mark);
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey);
    return () => {
      observer.disconnect();
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey);
      for (const w of document.querySelectorAll<HTMLElement>(WORD)) {
        w.removeAttribute("tabindex");
        w.removeAttribute("role");
        w.removeAttribute("aria-haspopup");
      }
      document.querySelector<HTMLElement>(".gharib-popup")?.hidePopover();
    };
  }, [on, pathname]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!open || !el) return;
    if (!el.matches(":popover-open")) el.showPopover();
    placePopover(el, open.word.getBoundingClientRect());
    if (open.keyboard) el.querySelector<HTMLElement>(".ayah-menu-body")?.focus();
    // Placed for where the word was: closed when the page moves.
    const close = () => el.hidePopover();
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  if (!open) return null;
  const where = parseGharibKey(open.keys[0]);
  const onAyahPage = pathname === "/ayah" || pathname === "/ayah/";

  return (
    <div
      ref={box}
      popover="auto"
      role="dialog"
      aria-label="معنى الكلمة"
      className="ayah-menu gharib-popup"
      onBeforeToggle={(e) => {
        if (e.newState === "closed") closedAt = performance.now();
      }}
      onToggle={(e) => {
        if (e.newState !== "closed") return;
        // Back to the word, for the keyboard (a popover shown from script does not do it).
        if (box.current?.contains(document.activeElement)) open.word.focus();
        light([]);
        setOpen(null);
      }}
      onClick={(e) => {
        // A tap on the backdrop (the popover itself, not its contents), or the link followed.
        if (e.target === e.currentTarget || (e.target as Element).closest("a")) box.current?.hidePopover();
      }}
    >
      <div className="ayah-menu-body space-y-2 outline-none" tabIndex={-1}>
        {open.keys.map((k) => {
          const [words, meaning] = entry(k)!;
          return (
            <div key={k}>
              <p className="quran text-xl text-accent">
                {/* In the form the chosen font expects (QuranWord): the Madinah font has no glyph for Tanzil's round zero. */}
                {words.split(" ").map((w, i) => (
                  <Fragment key={i}>
                    {i > 0 && " "}
                    <QuranWord text={w} />
                  </Fragment>
                ))}
              </p>
              <p className="text-sm leading-7">{meaning}</p>
            </div>
          );
        })}
        <p className="border-t border-border pt-2 text-xs text-muted">
          «السراج في بيان غريب القرآن»
          {where && !onAyahPage && (
            <>
              {" · "}
              <Link href={ayahInfoHref(where.surah, where.ayah)} className="text-accent hover:underline">
                معاني كلمات الآية والتفسير
              </Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
