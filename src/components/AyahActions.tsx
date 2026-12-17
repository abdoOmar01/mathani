"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { withBase } from "@/lib/base-path";
import { readPref, subscribePrefs } from "@/lib/prefs";
import { BOOKMARKS_KEY, parseBookmarks, toggleBookmark } from "@/lib/saved";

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
 * One delegated click handler for every copy/share/bookmark button on the page, so long surahs
 * don't need a client component per ayah. Buttons are plain server-rendered markup:
 *   <button data-ayah-action="copy|share" data-target="<id of the AyahText>"
 *           data-ref="البقرة: ٢٥٥" data-href="/ayah/?s=2&a=255">
 *   <button data-ayah-action="bookmark" data-key="2:255" data-label="…" data-href="/page/42#s2a255">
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

      if (ayahAction === "bookmark") {
        if (key && label && href) toggleBookmark({ key, label, href }); // markSaved follows (prefs change)
        return;
      }

      const el = target ? document.getElementById(target) : null;
      if (!el || !ref || !href) return;

      const clone = el.cloneNode(true) as HTMLElement;
      clone.querySelectorAll(".ayah-end, .qf-hafs").forEach((n) => n.remove()); // Tanzil's text only
      const ayahText = (clone.textContent ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
      const text = `${ayahText} ﴿${ref}﴾`;
      const url = new URL(withBase(href), location.origin).toString();

      try {
        if (ayahAction === "share" && navigator.share) {
          await navigator.share({ title: ref, text, url });
          return;
        }
        await navigator.clipboard.writeText(ayahAction === "share" ? `${text}\n${url}` : text);
        btn.dataset.done = "1";
        setTimeout(() => delete btn.dataset.done, 1500);
      } catch {
        // share sheet dismissed or clipboard blocked: nothing to do
      }
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
