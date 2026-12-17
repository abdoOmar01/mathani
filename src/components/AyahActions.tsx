"use client";

import { useEffect } from "react";
import { withBase } from "@/lib/base-path";

/**
 * One delegated click handler for every copy/share button on the page, so long surahs don't
 * need a client component per ayah. Buttons are plain server-rendered markup:
 *   <button data-ayah-action="copy|share" data-target="<id of the AyahText>"
 *           data-ref="البقرة: ٢٥٥" data-href="/surah/2/255">
 */
export function AyahActionsHandler() {
  useEffect(() => {
    const onClick = async (e: MouseEvent) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-ayah-action]");
      if (!btn) return;
      const { ayahAction, target, ref, href } = btn.dataset;
      const el = target ? document.getElementById(target) : null;
      if (!el || !ref || !href) return;

      const clone = el.cloneNode(true) as HTMLElement;
      clone.querySelectorAll(".ayah-end, .qf-hafs").forEach((n) => n.remove()); // Tanzil's text only
      const ayahText = (clone.textContent ?? "").replace(/ /g, " ").replace(/\s+/g, " ").trim();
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

