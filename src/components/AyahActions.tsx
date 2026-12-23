"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { cleanText } from "@/lib/ayah-dom";
import { withBase } from "@/lib/base-path";
import { play } from "@/lib/player";
import { readPref, subscribePrefs } from "@/lib/prefs";
import { quotation } from "@/lib/quran-text";
import { parsePlayKey } from "@/lib/reciters";
import { BOOKMARKS_KEY, parseBookmarks, toggleBookmark } from "@/lib/saved";

const TOAST_ID = "ayah-toast";
let toastTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * A short message in the toast (rendered by AyahActionsHandler), also read out by screen readers. With
 * an `action` (undo), a button for it, and longer to reach it: until the pointer or the focus is off it.
 */
export function showToast(message: string, action?: { label: string; run: () => void }) {
  const el = document.getElementById(TOAST_ID);
  if (!el) return;
  clearTimeout(toastTimer);
  el.textContent = message;
  delete el.dataset.hidden;
  delete el.dataset.action;
  const hide = () => {
    el.dataset.hidden = "";
  };
  if (action) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = action.label;
    button.onclick = () => {
      clearTimeout(toastTimer);
      hide();
      action.run();
    };
    el.dataset.action = "";
    el.append(button);
  }
  const wait = () => {
    toastTimer = setTimeout(() => (el.matches(":hover, :focus-within") ? wait() : hide()), action ? 6000 : 1800);
  };
  wait();
}

/** Copies a text, or opens the device's share sheet with it and a link (copies both where there is none). */
export async function copyOrShare(share: boolean, { text, title, href, several }: { text: string; title: string; href: string; several?: boolean }) {
  const url = new URL(withBase(href), location.origin).toString();
  const what = several ? "الآيات" : "الآية";
  try {
    if (share && navigator.share) {
      await navigator.share({ title, text, url });
      return;
    }
    await navigator.clipboard.writeText(share ? `${text}\n${url}` : text);
    showToast(share ? `نُسخت ${what} مع رابطها` : `نُسخت ${what}`);
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return; // the share sheet was dismissed
    showToast(share ? "تعذّرت المشاركة" : "تعذّر النسخ");
  }
}

/**
 * Marks every bookmark button on the page whose place is saved (data-saved, aria-pressed). Pages
 * that render their buttons after loading data (the ayah page) call it themselves.
 */
export function markSaved() {
  const saved = new Set(parseBookmarks(readPref(BOOKMARKS_KEY)).map((b) => b.key));
  for (const btn of document.querySelectorAll<HTMLButtonElement>('button[data-ayah-action="bookmark"]')) {
    const on = saved.has(btn.dataset.key ?? "");
    if (on) btn.dataset.saved = "";
    else delete btn.dataset.saved;
    btn.setAttribute("aria-pressed", String(on));
  }
}

/**
 * One delegated click handler for every listen/copy/share/bookmark button on the page, so long surahs
 * don't need a client component per ayah. Buttons are plain server-rendered markup:
 *   <button data-ayah-action="copy|share" data-target="<id of the AyahText>"
 *           data-ref="البقرة: ٢٥٥" data-href="/ayah/?s=2&a=255">
 *   <button data-ayah-action="bookmark" data-key="2:255" data-label="…" data-href="/page/42#s2a255">
 *   <button data-ayah-action="play" data-play="hafs:2:255"> (the riwaya, and its own ayah number)
 * (The button on a surah's title is a component of its own: SurahPlayButton.)
 * It lives in the root layout, so it outlives page turns: bookmark buttons are re-marked on every
 * navigation and whenever the saved places change (in this tab or another).
 */
export function AyahActionsHandler() {
  const pathname = usePathname();

  useEffect(() => {
    const frame = requestAnimationFrame(markSaved);
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  useEffect(() => subscribePrefs(markSaved), []);

  useEffect(() => {
    const onClick = async (e: MouseEvent) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-ayah-action]");
      if (!btn) return;
      const { ayahAction, target, ref, href, key, label } = btn.dataset;

      if (ayahAction === "play") {
        const at = parsePlayKey(btn.dataset.play);
        if (at) void play(at);
        return;
      }

      if (ayahAction === "bookmark") {
        if (!key || !label || !href) return;
        const saved = toggleBookmark({ key, label, href }); // markSaved follows (prefs change)
        showToast(saved ? "حُفظت في المحفوظات" : "أُزيلت من المحفوظات");
        return;
      }

      const el = target ? document.getElementById(target) : null;
      if (!el || !ref || !href) return;

      // An ayah of another riwaya's mushaf (RiwayaReader), or, on the ayah page, the ayah's text in the
      // riwaya chosen in the settings when it is shown (RiwayaAyahBox): copied naming the riwaya.
      const riwaya = el.matches(".riwaya-text")
        ? el
        : document.documentElement.dataset.riwaya && target
          ? document.querySelector<HTMLElement>(`.riwaya-text[data-riwaya-of="${CSS.escape(target)}"]`)
          : null;
      const text = quotation(cleanText(riwaya ?? el), ref, { riwaya: riwaya?.dataset.name });
      await copyOrShare(ayahAction === "share", { text, title: ref, href });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return <div id={TOAST_ID} role="status" aria-live="polite" className="toast" data-hidden="" />;
}
