"use client";

import { useEffect } from "react";

/**
 * Colours the words of a tajweed rule in the ayah while its row (data-tj, data-tj-at) is hovered
 * or focused; a tap or click keeps it coloured until another row is chosen or it is tapped again.
 * The ayah's words are <span data-w> inside #target (AyahText wordSpans); the colour per rule is
 * CSS ([data-tj-on="<rule>"] in globals.css).
 */
export function TajweedHighlight({ target }: { target: string }) {
  useEffect(() => {
    const box = document.querySelector<HTMLElement>(`[data-tj-for="${CSS.escape(target)}"]`);
    const ayah = document.getElementById(target);
    if (!box || !ayah) return;
    let pinned: HTMLElement | null = null;

    const show = (row: HTMLElement | null) => {
      for (const w of ayah.querySelectorAll<HTMLElement>("[data-tj-on]")) delete w.dataset.tjOn;
      for (const r of box.querySelectorAll<HTMLElement>("[data-tj-active]")) delete r.dataset.tjActive;
      if (!row) return;
      row.dataset.tjActive = "";
      for (const range of (row.dataset.tjAt ?? "").split(" ")) {
        const [from, to] = range.split("-").map(Number);
        for (let i = from; i <= to; i++) {
          const w = ayah.querySelector<HTMLElement>(`[data-w="${i}"]`);
          if (w) w.dataset.tjOn = row.dataset.tj;
        }
      }
    };
    const rowAt = (n: EventTarget | null) => (n instanceof Element ? n.closest<HTMLElement>("[data-tj]") : null);
    const rowOf = (e: Event) => rowAt(e.target);

    const onOver = (e: Event) => {
      const row = rowOf(e);
      if (row) show(row);
    };
    const onOut = (e: PointerEvent | FocusEvent) => {
      if (rowAt(e.relatedTarget) === rowOf(e)) return; // still in the same row
      show(pinned);
    };
    const onClick = (e: Event) => {
      const row = rowOf(e);
      if (!row) return;
      pinned = pinned === row ? null : row;
      show(pinned);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "Enter" || e.key === " ") && rowOf(e)) {
        e.preventDefault();
        onClick(e);
      }
    };

    box.addEventListener("pointerover", onOver);
    box.addEventListener("pointerout", onOut);
    box.addEventListener("focusin", onOver);
    box.addEventListener("focusout", onOut);
    box.addEventListener("click", onClick);
    box.addEventListener("keydown", onKey);
    return () => {
      box.removeEventListener("pointerover", onOver);
      box.removeEventListener("pointerout", onOut);
      box.removeEventListener("focusin", onOver);
      box.removeEventListener("focusout", onOut);
      box.removeEventListener("click", onClick);
      box.removeEventListener("keydown", onKey);
      show(null);
    };
  }, [target]);
  return null;
}
