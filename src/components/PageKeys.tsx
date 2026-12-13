"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Arrow keys turn mushaf pages: ← next, → previous (pages turn leftward in an Arabic mushaf). */
export function PageKeys({ prev, next }: { prev?: string; next?: string }) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowLeft" && next) router.push(next);
      if (e.key === "ArrowRight" && prev) router.push(prev);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, prev, next]);
  return null;
}
