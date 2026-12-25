"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, Suspense, use, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { QuranWord } from "@/components/AyahText";
import { parseGharibKey, type GharibPopupData } from "@/lib/gharib";
import { MarkedWords } from "@/components/MarkedWords";
import { entryStrip } from "@/lib/ayah-dom";
import { load, mutashabihFile, type DataMeta, type MutashabihData } from "@/lib/ayah-data";
import { parseMutashabihKey, placesCount } from "@/lib/mutashabih";
import { markPopupClosed, placePopover } from "@/lib/popover";
import { SETTINGS_KEY, parseSettings, readPref, subscribePrefs } from "@/lib/prefs";
import { arNum, ayahInfoHref } from "@/lib/quran-text";

/** The marked words: غريب (data-gh) and in a span another ayah shares (data-mt), the latter outside. */
const GH = "[data-gh]";
const MT = "[data-mt]";

/** The part of the page a word is in, in the view the reader sees (both views are in the page). */
const scopeOf = (word: HTMLElement): ParentNode => word.closest(".view-page, .view-ayahs, .q-hero") ?? document;

/** Marks the words of غريب entries, each entry as one strip (entryStrip), and unmarks those marked before. */
const strips: Record<"ghOpen" | "ghHover", HTMLElement[]> = { ghOpen: [], ghHover: [] };
function markEntries(as: keyof typeof strips, keys: string[] = [], scope: ParentNode = document) {
  for (const el of strips[as]) delete el.dataset[as];
  strips[as] = [];
  if (!keys.length) return;
  const words = [...scope.querySelectorAll<HTMLElement>(GH)].filter((w) => keysOf(w, "gh").some((k) => keys.includes(k)));
  const strip = entryStrip(scope, GH, new Set(words));
  for (const [el, place] of strip) el.dataset[as] = place;
  strips[as] = [...strip.keys()];
}

/** Marks the words of the similar spans opened (data-mt-open; data-mt-diff: a word that differs). */
let spans: HTMLElement[] = [];
function markSpans(mts: string[] = [], scope: ParentNode = document) {
  for (const w of spans) {
    delete w.dataset.mtOpen;
    delete w.dataset.mtDiff;
  }
  spans = mts.length ? [...scope.querySelectorAll<HTMLElement>(MT)].filter((w) => spanKeys(w).some((k) => mts.includes(k))) : [];
  for (const w of spans) {
    w.dataset.mtOpen = "";
    if (keysOf(w, "mt").some((k) => k.endsWith("*") && mts.includes(k.slice(0, -1)))) w.dataset.mtDiff = "";
  }
}

/** The entries of a page's GharibData blocks, parsed once per block. */
const parsed = new WeakMap<Element, GharibPopupData>();
function entry(key: string): [string, string] | undefined {
  for (const el of document.querySelectorAll("span[hidden][data-gharib]")) {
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

/** A word's keys (data-gh, data-mt); a similar span's without the * of a word that differs. */
const keysOf = (el: HTMLElement | null, attr: "gh" | "mt") => (el?.dataset[attr] ?? "").split(" ").filter(Boolean);
const spanKeys = (el: HTMLElement | null) => [...new Set(keysOf(el, "mt").map((k) => k.replace(/\*$/, "")))];

interface Open {
  keys: string[];
  mt: string[];
  word: HTMLElement;
  keyboard: boolean;
}

/** «الأعراف ١٦٠», linking to that ayah's المتشابه. */
function Place({ surah, ayah, meta }: { surah: number; ayah: number; meta: DataMeta }) {
  return (
    <Link href={ayahInfoHref(surah, ayah) + "#mutashabih"} className="text-accent hover:underline whitespace-nowrap">
      {meta.surahs[surah - 1].name} {arNum(ayah)}
    </Link>
  );
}

/**
 * The similar places of the tapped spans, from their surahs' data files (in the offline download):
 * the other place of a pair, its words that differ marked (this ayah's are marked in the text), or
 * the places of a repeated span.
 */
function SimilarPlaces({ keys, onAyahPage }: { keys: string[]; onAyahPage: boolean }) {
  const refs = keys.map(parseMutashabihKey).filter((k) => k !== null);
  const meta = use(load<DataMeta>("/data/meta.json"));
  const files = refs.map((r) => use(load<MutashabihData>(mutashabihFile(r.surah))));
  const failed = [meta, ...files].find((f) => !f.ok);
  if (failed || !meta.ok) return <p className="text-xs text-muted">تعذر تحميل المواضع، تحقق من الاتصال.</p>;
  // The ayah of the spans, for the link to all its places.
  const pair = refs.findIndex((r) => r.kind === "p");
  const at = pair >= 0 && files[pair].ok ? files[pair].data.pairs[refs[pair].index] : undefined;
  const here = at ? [refs[pair].surah, at[0]] : undefined;
  return (
    <>
      {refs.map((r, i) => {
        const file = files[i];
        if (!file.ok) return null;
        if (r.kind === "g") {
          const g = file.data.groups[r.index];
          if (!g) return null;
          return (
            <div key={keys[i]}>
              <p className="text-lg leading-8">
                <MarkedWords words={g[0]} diffs={[]} />
              </p>
              <p className="text-xs text-muted">تكررت بلفظها في {placesCount(g[1].length)}:</p>
              <p className="text-sm leading-7">
                {g[1].map(([s, a], k) => (
                  <Fragment key={k}>
                    {k > 0 && "، "}
                    <Place surah={s} ayah={a} meta={meta.data} />
                  </Fragment>
                ))}
              </p>
            </div>
          );
        }
        const p = file.data.pairs[r.index];
        if (!p) return null;
        const [, , , diffs, [os, oa, start, words, from, to, odiffs]] = p;
        const same = !diffs.length && !odiffs.length;
        return (
          <div key={keys[i]}>
            <p className="text-xs text-muted">
              {same ? "بلفظها في " : "وفي "}
              <Place surah={os} ayah={oa} meta={meta.data} />:
            </p>
            <p className="text-lg leading-8">
              <MarkedWords words={words} start={start} from={from} to={to} diffs={odiffs} />
            </p>
          </div>
        );
      })}
      {here && !onAyahPage && (
        <p className="text-xs">
          <Link href={ayahInfoHref(here[0], here[1]) + "#mutashabih"} className="text-accent hover:underline">
            كل مواضع الآية وتوجيه المتشابه
          </Link>
        </p>
      )}
    </>
  );
}

/**
 * The meaning of a غريب word (Settings.gharib, «تمييز الكلمات الغريبة»): the words AyahText marks
 * (<span class="gh" data-gh="2:2:1">) are underlined, and a tap or Enter on one opens a small popup
 * by it with the word and its meaning from «السراج» (from the page's GharibData), and a link to the
 * ayah's page. With the setting off the words are plain text and taps do what they always did.
 *
 * The same for المتشابه اللفظي (Settings.mutashabih, «تمييز المتشابهات»): the words of a span
 * another ayah shares (<span class="mt" data-mt="2.17 2g5">) light up, the words that differ
 * marked, and the popup lists the other places (SimilarPlaces). A word that is both shows both.
 */
export function GharibPopup() {
  const [open, setOpen] = useState<Open | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const raw = useSyncExternalStore(subscribePrefs, () => readPref(SETTINGS_KEY), () => null);
  const settings = parseSettings(raw);
  const [gh, mt] = [settings.gharib, settings.mutashabih];

  useEffect(() => {
    if (!gh && !mt) return;
    const WORD = [gh && GH, mt && MT].filter(Boolean).join(", ");
    // The marked elements of the word tapped (the target is inside both when it is both).
    const marked = (target: Element) => {
      // A word the riwaya reads differently keeps its own popup (WordPopup) for its difference.
      const m = mt && !target.closest(".rw-diff") ? target.closest<HTMLElement>(MT) : null;
      const g = gh ? (target.closest<HTMLElement>(GH) ?? m?.querySelector<HTMLElement>(GH) ?? null) : null;
      return { g, m };
    };
    const show = (target: Element, keyboard: boolean) => {
      const { g, m } = marked(target);
      const keys = keysOf(g, "gh").filter((k) => entry(k));
      const mts = spanKeys(m);
      if (!keys.length && !mts.length) return false;
      // Every word of the tapped entries.
      const scope = scopeOf((g ?? m)!);
      markEntries("ghOpen", keys, scope);
      markSpans(mts, scope);
      setOpen({ keys, mt: mts, word: (m ?? g)!, keyboard });
      return true;
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (getSelection()?.toString()) return; // selecting text, not tapping a word
      const target = e.target as Element;
      if (target.closest?.(WORD) && show(target, e.detail === 0)) e.preventDefault();
    };
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as Element;
      if (target.closest?.(WORD) && (e.key === "Enter" || e.key === " ") && show(target, true)) e.preventDefault();
    };
    // A mouse over a word marks its whole entry; over what is between two of its words, it stays marked.
    const onOver = (e: PointerEvent) => {
      if (!gh || e.pointerType === "touch") return;
      const target = e.target as Element;
      if (target.closest?.("[data-gh-hover='gap']")) return;
      const word = target.closest?.<HTMLElement>(GH);
      if (word) markEntries("ghHover", keysOf(word, "gh"), scopeOf(word));
      else markEntries("ghHover");
    };
    const onLeave = () => markEntries("ghHover");
    // Words are focusable only while a setting is on, including words rendered later (the ayah
    // page loads its ayah after the first paint): one stop per word, the outer mark.
    const mark = () => {
      for (const w of document.querySelectorAll<HTMLElement>(WORD)) {
        const outer = w.matches(MT) || !mt || !w.closest(MT);
        if (!outer || w.hasAttribute("tabindex")) continue;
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
    document.addEventListener("pointerover", onOver);
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      observer.disconnect();
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerover", onOver);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      onLeave();
      for (const w of document.querySelectorAll<HTMLElement>(`${GH}, ${MT}`)) {
        w.removeAttribute("tabindex");
        w.removeAttribute("role");
        w.removeAttribute("aria-haspopup");
      }
      document.querySelector<HTMLElement>(".gharib-popup")?.hidePopover();
    };
  }, [gh, mt, pathname]);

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
  const where = open.keys.length ? parseGharibKey(open.keys[0]) : null;
  const onAyahPage = pathname === "/ayah" || pathname === "/ayah/";

  return (
    <div
      ref={box}
      popover="auto"
      role="dialog"
      aria-label={open.keys.length ? "معنى الكلمة" : "المتشابه اللفظي"}
      className="ayah-menu gharib-popup"
      onBeforeToggle={(e) => {
        if (e.newState === "closed") markPopupClosed();
      }}
      onToggle={(e) => {
        if (e.newState !== "closed") return;
        // Back to the word, for the keyboard (a popover shown from script does not do it).
        if (box.current?.contains(document.activeElement)) open.word.focus();
        markEntries("ghOpen");
        markSpans();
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
        {open.keys.length > 0 && (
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
        )}
        {open.mt.length > 0 && (
          <div className="space-y-2 border-t border-border pt-2 first:border-t-0 first:pt-0">
            <p className="text-xs font-semibold text-muted">المتشابه اللفظي</p>
            <Suspense fallback={<p className="text-xs text-muted">جارٍ التحميل…</p>}>
              <SimilarPlaces keys={open.mt} onAyahPage={onAyahPage} />
            </Suspense>
          </div>
        )}
      </div>
    </div>
  );
}
