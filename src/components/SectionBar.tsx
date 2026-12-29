"use client";

import { useEffect, useRef, useState } from "react";
import { SECTION_PICKED, goToSection } from "@/components/AyahSection";
import { SECTIONS, type SectionId } from "@/lib/ayah-sections";

/** What the reader does to scroll the page themselves, after which a section picked is not held to. */
const SCROLLS = ["wheel", "touchmove", "keydown", "pointerdown"] as const;

/**
 * The ayah page's sections in one row, kept under the site header while the page scrolls: a tap opens a
 * section and goes to it, and the one being read is marked (none while it is still the ayah). On a narrow
 * screen the row swipes sideways (PageTurn leaves it alone), faded at an end with more past it.
 */
export function SectionBar({ shown }: { shown: SectionId[] }) {
  const bar = useRef<HTMLElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    const el = bar.current;
    const page = el?.closest("article");
    if (!el || !page) return;
    // The section a chip or a link led to: near the page's end it may be too short to reach the bar.
    let picked: string | null = null;
    let frame = 0;
    const update = () => {
      frame = 0;
      const { top, bottom } = el.getBoundingClientRect();
      el.toggleAttribute("data-stuck", top <= parseFloat(getComputedStyle(el).top) + 1);
      let at: string | null = null;
      // A section scrolled to stops a little under the bar (scroll-margin).
      for (const s of page.querySelectorAll<HTMLElement>(".ayah-section")) {
        if (s.getBoundingClientRect().top <= bottom + 24) at = s.id.slice("sec-".length);
      }
      setCurrent(picked ?? at);
    };
    const soon = () => {
      frame ||= requestAnimationFrame(update);
    };
    const onPick = (e: Event) => {
      picked = (e as CustomEvent<string>).detail;
      soon();
    };
    const letGo = () => {
      picked = null;
    };
    const sizes = new ResizeObserver(soon); // sections opened, folded, or loaded
    sizes.observe(page);
    window.addEventListener("scroll", soon, { passive: true });
    window.addEventListener(SECTION_PICKED, onPick);
    for (const type of SCROLLS) window.addEventListener(type, letGo, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      window.removeEventListener("scroll", soon);
      window.removeEventListener(SECTION_PICKED, onPick);
      for (const type of SCROLLS) window.removeEventListener(type, letGo);
    };
  }, []);

  // Which ends of the row have more past them.
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const update = () => {
      const past = Math.abs(el.scrollLeft); // negative in a right-to-left row
      el.toggleAttribute("data-more-before", past > 2);
      el.toggleAttribute("data-more-after", past < el.scrollWidth - el.clientWidth - 2);
    };
    const sizes = new ResizeObserver(update);
    sizes.observe(el);
    el.addEventListener("scroll", update, { passive: true });
    return () => {
      sizes.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, [shown.length]);

  // The marked chip is kept in sight, by the row alone: scrollIntoView could move the page.
  useEffect(() => {
    const el = row.current;
    const chip = current && el?.querySelector(`[data-section="${current}"]`);
    if (!el || !chip) return;
    const [r, c] = [el.getBoundingClientRect(), chip.getBoundingClientRect()];
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: c.left + c.width / 2 - (r.left + r.width / 2), behavior: smooth ? "smooth" : "auto" });
  }, [current]);

  return (
    <nav ref={bar} aria-label="أقسام الصفحة" className="section-bar">
      <div ref={row} className="section-row">
        <div className="mx-auto flex w-max gap-1.5">
          {SECTIONS.filter(({ id }) => shown.includes(id)).map(({ id, chip }) => (
            <button
              key={id}
              type="button"
              data-section={id}
              aria-current={current === id || undefined}
              onClick={() => goToSection(id)}
              className="whitespace-nowrap rounded-full bg-accent-soft px-3 py-1.5 text-accent hover:underline aria-current:bg-accent aria-current:text-surface"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>
    </nav>
  );
}
