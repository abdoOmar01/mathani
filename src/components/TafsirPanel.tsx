"use client";

import { useId, useState, useSyncExternalStore } from "react";
import { arNum } from "@/lib/quran-text";

export interface TafsirTab {
  id: string;
  short: string; // the tab's label, e.g. «السعدي»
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

  const choose = (id: string) => {
    setPicked(id);
    localStorage.setItem(STORAGE_KEY, id);
  };

  const active = picked ?? saved;
  const current = tabs.find((t) => t.id === active) ?? tabs[0];
  if (!current) return null;

  return (
    <div>
      {/* One row however narrow the screen: short names, the full title below. */}
      <div
        role="tablist"
        aria-label="كتب التفسير"
        className="grid gap-1 rounded-xl bg-background p-1 mb-3"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`${baseId}-tab-${t.id}`}
            aria-selected={t.id === current.id}
            aria-controls={`${baseId}-panel`}
            title={t.title}
            onClick={() => choose(t.id)}
            className={`truncate rounded-lg px-2 py-1.5 text-sm transition-colors ${
              t.id === current.id ? "bg-surface text-accent shadow font-bold" : "text-muted hover:text-foreground"
            }`}
          >
            {t.short}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-tab-${current.id}`}>
        <p className="text-xs text-muted mb-3">
          <span className="font-bold text-foreground">{current.title}</span> · {current.author}
          {current.ayahTo > current.ayahFrom &&
            ` · هذا الموضع يفسّر الآيات ${arNum(current.ayahFrom)}–${arNum(current.ayahTo)} معًا`}
        </p>
        <div className="tafsir" dangerouslySetInnerHTML={{ __html: current.html }} />
      </div>
    </div>
  );
}
