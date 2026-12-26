"use client";

import { useEffect } from "react";
import { entryStrip } from "@/lib/ayah-dom";

/**
 * Colours the words of a tajweed rule in the ayah while its row (data-tj, data-tj-at) is hovered
 * or focused; a tap or click keeps it coloured until another row is chosen or it is tapped again.
 * The ayah's words are <span data-w> inside #target (AyahText wordSpans); the colour per rule is
 * CSS ([data-tj-on="<rule>"] in globals.css).
 * Also used by the غريب section (rows data-tj="gharib"): each section has its own box
 * (data-tj-for="<target>" data-tj-box="<box>") and marks words with its own attribute
 * (data-tj-on for tajweed, data-<box>-on otherwise), so neither clears the other's word. The words of
 * a غريب entry are marked as one strip, with what is between them (entryStrip).
 */
export function TajweedHighlight({ target, box: boxName = "tajweed" }: { target: string; box?: string }) {
  useEffect(() => {
    const box = document.querySelector<HTMLElement>(
      `[data-tj-for="${CSS.escape(target)}"][data-tj-box="${CSS.escape(boxName)}"]`,
    );
    const ayah = document.getElementById(target);
    if (!box || !ayah) return;
    let pinned: HTMLElement | null = null;
    let lit: HTMLElement[] = [];
    const attr = boxName === "tajweed" ? "tjOn" : `${boxName}On`;

    const show = (row: HTMLElement | null) => {
      for (const w of lit) delete w.dataset[attr];
      lit = [];
      for (const r of box.querySelectorAll<HTMLElement>("[data-tj-active]")) delete r.dataset.tjActive;
      if (!row) return;
      row.dataset.tjActive = "";
      for (const range of (row.dataset.tjAt ?? "").split(" ")) {
        if (!range) continue;
        const [from, to] = range.split("-").map(Number);
        for (let i = from; i <= to; i++) {
          const w = ayah.querySelector<HTMLElement>(`[data-w="${i}"]`);
          if (w) {
            w.dataset[attr] = row.dataset.tj;
            lit.push(w);
          }
        }
      }
      if (boxName !== "gharib") return;
      const strip = entryStrip(ayah, "[data-w]", new Set(lit));
      for (const [el, place] of strip) el.dataset[attr] = place;
      lit = [...strip.keys()];
    };
    const rowAt = (n: EventTarget | null) => (n instanceof Element ? n.closest<HTMLElement>("[data-tj]") : null);
    const rowOf = (e: Event) => rowAt(e.target);

    // Hover is for a mouse or pen: a finger touching a row to scroll past it is not choosing it.
    const touch = (e: Event) => e instanceof PointerEvent && e.pointerType === "touch";
    const onOver = (e: Event) => {
      if (touch(e)) return;
      const row = rowOf(e);
      if (row) show(row);
    };
    const onOut = (e: PointerEvent | FocusEvent) => {
      if (touch(e)) return;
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
  }, [target, boxName]);
  return null;
}
