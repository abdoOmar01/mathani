"use client";

import { useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { arNum } from "@/lib/quran-text";

export interface TafsirTab {
  id: string;
  title: string;
  author: string;
  ayahFrom: number;
  ayahTo: number;
  html: string; // sanitized at build time (pipeline/build-db.ts)
}

const STORAGE_KEY = "preferred-tafsir";

const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
};

export function TafsirPanel({ tabs }: { tabs: TafsirTab[] }) {
  // The reader's preferred tafsir is remembered across ayahs and visits.
  const saved = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(STORAGE_KEY),
    () => null,
  );
  const [picked, setPicked] = useState<string | null>(null);
  const baseId = useId();
  const list = useRef<HTMLDivElement>(null);

  const choose = (id: string) => {
    setPicked(id);
    localStorage.setItem(STORAGE_KEY, id);
  };

  const active = picked ?? saved;
  const current = tabs.find((t) => t.id === active) ?? tabs[0];
  if (!current) return null;

  // Tabs pattern: one tab stop; arrows move along the row (in reading order: ← is the next tab
  // in Arabic), Home / End go to the ends, and the tab reached is selected.
  const onKeyDown = (e: KeyboardEvent) => {
    const i = tabs.indexOf(current);
    const to = { ArrowLeft: i + 1, ArrowRight: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const t = tabs[(to + tabs.length) % tabs.length];
    choose(t.id);
    list.current?.querySelector<HTMLElement>(`[data-tab="${CSS.escape(t.id)}"]`)?.focus();
  };

  return (
    <div>
      <div ref={list} role="tablist" aria-label="كتب التفسير" className="flex flex-wrap gap-2 mb-4" onKeyDown={onKeyDown}>
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`${baseId}-tab-${t.id}`}
            data-tab={t.id}
            tabIndex={t.id === current.id ? 0 : -1}
            aria-selected={t.id === current.id}
            aria-controls={`${baseId}-panel`}
            onClick={() => choose(t.id)}
            className={`rounded-full px-4 py-1.5 text-sm border transition-colors ${
              t.id === current.id
                ? "bg-accent text-surface border-accent"
                : "border-border hover:border-accent"
            }`}
          >
            {t.title}
          </button>
        ))}
      </div>
      <div role="tabpanel" tabIndex={0} id={`${baseId}-panel`} aria-labelledby={`${baseId}-tab-${current.id}`}>
        <p className="text-xs text-muted mb-3">
          {current.author}
          {current.ayahTo > current.ayahFrom &&
            ` · هذا الموضع يفسّر الآيات ${arNum(current.ayahFrom)}–${arNum(current.ayahTo)} معًا`}
        </p>
        <div className="tafsir" dangerouslySetInnerHTML={{ __html: current.html }} />
      </div>
    </div>
  );
}
