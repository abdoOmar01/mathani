"use client";

import { useEffect } from "react";

/** Scrolls the current item ([aria-current="page"]) of a horizontally scrolling list into view. */
export function RevealCurrent({ list }: { list: string }) {
  useEffect(() => {
    const el = document.querySelector<HTMLElement>(`#${list} [aria-current="page"]`);
    const box = el?.parentElement;
    if (!el || !box || box.scrollWidth <= box.clientWidth) return;
    box.scrollLeft += el.getBoundingClientRect().left - box.getBoundingClientRect().left - (box.clientWidth - el.offsetWidth) / 2;
  }, [list]);
  return null;
}
