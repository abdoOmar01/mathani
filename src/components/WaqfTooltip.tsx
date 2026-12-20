"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { markWaqfTipClosed } from "@/lib/popover";

const GAP = 6;
const MARGIN = 12;

/** The explanation of a pause or sajda mark, as <WaqfDefinitions> set it in the mark's ::after. */
function tipText(el: Element) {
  const content = getComputedStyle(el, "::after").content;
  if (!content || content === "none" || content === "normal") return "";
  return content.replace(/^"|"$/g, "").replace(/\\(.)/g, "$1");
}

/**
 * One tooltip for every pause mark on the page (hover, keyboard focus, or a tap on touch screens),
 * placed above the mark (below it if there's no room) and kept inside the screen, which matters
 * on phones where a mark is often near the edge.
 */
export function WaqfTooltip() {
  const [tip, setTip] = useState<{ text: string; anchor: DOMRect } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const current = useRef<Element | null>(null);

  useEffect(() => {
    document.documentElement.classList.add("waqf-tips");
    const show = (e: Event) => {
      const el = (e.target as Element).closest?.(".waqf");
      if (!el || el === current.current) return;
      const text = tipText(el);
      if (!text) return;
      current.current = el;
      setTip({ text, anchor: el.getBoundingClientRect() });
    };
    const hide = (e: Event) => {
      const el = (e.target as Element).closest?.(".waqf");
      const to = (e as FocusEvent | PointerEvent).relatedTarget as Element | null;
      if (!el || el !== current.current || to?.closest?.(".waqf") === el) return;
      if (e.type === "pointerout" && document.activeElement === el) return; // a tapped mark stays open
      // A tapped mark's tip, closed by a tap elsewhere: that tap only closes it (ReaderChrome).
      if (e.type === "focusout") markWaqfTipClosed();
      current.current = null;
      setTip(null);
    };
    const hideAll = () => {
      current.current = null;
      setTip(null);
    };
    document.addEventListener("pointerover", show);
    document.addEventListener("focusin", show);
    document.addEventListener("pointerout", hide);
    document.addEventListener("focusout", hide);
    window.addEventListener("scroll", hideAll, { passive: true });
    window.addEventListener("resize", hideAll);
    return () => {
      document.documentElement.classList.remove("waqf-tips");
      document.removeEventListener("pointerover", show);
      document.removeEventListener("focusin", show);
      document.removeEventListener("pointerout", hide);
      document.removeEventListener("focusout", hide);
      window.removeEventListener("scroll", hideAll);
      window.removeEventListener("resize", hideAll);
    };
  }, []);

  // Place the box once its size is known, before it is painted.
  useLayoutEffect(() => {
    const el = box.current;
    if (!tip || !el) return;
    const { width, height } = el.getBoundingClientRect();
    const a = tip.anchor;
    const vw = document.documentElement.clientWidth;
    const above = a.top - GAP - height;
    el.style.left = `${Math.min(Math.max(a.left + a.width / 2 - width / 2, MARGIN), vw - width - MARGIN)}px`;
    el.style.top = `${above >= MARGIN ? above : a.bottom + GAP}px`;
    el.style.visibility = "visible";
  }, [tip]);

  if (!tip) return null;
  return (
    <div ref={box} role="tooltip" className="waqf-tooltip" style={{ left: 0, top: 0, visibility: "hidden" }}>
      {tip.text}
    </div>
  );
}
