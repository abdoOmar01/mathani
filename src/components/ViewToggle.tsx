"use client";

import { useSyncExternalStore } from "react";
import { Segmented } from "@/components/Segmented";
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

const view = (label: string, icon: string) => (
  <>
    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={icon} />
    </svg>
    {label}
  </>
);
const VIEWS: [View, React.ReactNode][] = [
  ["page", view("صفحة", "M6 3h12v18H6zM9 7h6M9 10.5h6M9 14h6M9 17.5h4")], // a page of lines
  ["ayahs", view("آيات", "M4 6h16M4 12h16M4 18h16")], // a list of rows
];

/**
 * Switches the reader between the mushaf page and its ayahs one per row. The choice is a reader
 * setting, so every page opens in it; the reader stays at the ayah they were reading.
 */
export function ViewToggle() {
  const raw = useSyncExternalStore(subscribePrefs, () => readPref(SETTINGS_KEY), () => null);
  const settings = parseSettings(raw);

  const choose = (view: View) => {
    const at = topAnchor();
    const next = { ...settings, view };
    applySettings(next);
    writePref(SETTINGS_KEY, JSON.stringify(next));
    if (!scrollToAnchor(at)) window.scrollTo({ top: 0 });
  };

  return (
    <Segmented
      label="طريقة العرض"
      value={settings.view}
      options={VIEWS}
      onChange={choose}
      className="flex shrink-0 gap-0.5 rounded-xl border border-border bg-surface p-0.5"
      itemClass={(on) =>
        `flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm ${on ? "bg-accent-soft text-accent font-bold" : "text-muted hover:text-foreground"}`
      }
    />
  );
}
