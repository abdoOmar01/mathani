"use client";

import { useSyncExternalStore } from "react";
import { scrollToAnchor, topAnchor } from "@/components/ScrollToHash";
import {
  SETTINGS_KEY,
  applySettings,
  parseSettings,
  readPref,
  subscribePrefs,
  writePref,
  type View,
} from "@/lib/prefs";

const VIEWS: [View, string, React.ReactNode][] = [
  [
    "page",
    "صفحة",
    // a page of lines
    <path key="p" d="M6 3h12v18H6zM9 7h6M9 10.5h6M9 14h6M9 17.5h4" />,
  ],
  [
    "ayahs",
    "آيات",
    // a list of rows
    <path key="a" d="M4 6h16M4 12h16M4 18h16" />,
  ],
];

/**
 * Switches the reader between the mushaf page and its ayahs one per row. The choice is a reader
 * setting, so every page opens in it; the reader stays at the ayah they were reading.
 */
export function ViewToggle() {
  const raw = useSyncExternalStore(subscribePrefs, () => readPref(SETTINGS_KEY), () => null);
  const settings = parseSettings(raw);

  const choose = (view: View) => {
    if (view === settings.view) return;
    const at = topAnchor();
    const next = { ...settings, view };
    applySettings(next);
    writePref(SETTINGS_KEY, JSON.stringify(next));
    if (!scrollToAnchor(at)) window.scrollTo({ top: 0 });
  };

  return (
    <div className="flex shrink-0 gap-0.5 rounded-xl border border-border bg-surface p-0.5" role="radiogroup" aria-label="طريقة العرض">
      {VIEWS.map(([view, label, icon]) => (
        <button
          key={view}
          role="radio"
          aria-checked={settings.view === view}
          onClick={() => choose(view)}
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm ${
            settings.view === view ? "bg-accent-soft text-accent font-bold" : "text-muted hover:text-foreground"
          }`}
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {icon}
          </svg>
          {label}
        </button>
      ))}
    </div>
  );
}
