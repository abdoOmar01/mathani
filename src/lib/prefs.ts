// Reader preferences in localStorage, readable via useSyncExternalStore and kept in sync across
// components (same tab) and tabs.

export const SETTINGS_KEY = "reader-settings";
export const LAST_READ_KEY = "last-read";
const CHANGE_EVENT = "reader-prefs-change";

export type Theme = "system" | "light" | "dark";
/** Fonts for the Quran text (loaded in layout.tsx, selected in globals.css by html[data-qfont]). */
export const QURAN_FONTS = [
  { id: "hafs", label: "مصحف المدينة" },
  { id: "amiri", label: "أميري قرآن" },
  { id: "scheherazade", label: "شهرزاد" },
  { id: "naskh", label: "نسخ" },
] as const;
export type QuranFont = (typeof QURAN_FONTS)[number]["id"];
/** How the reader shows a page: the 15 mushaf lines, or its ayahs one per row (html[data-view]). */
export type View = "page" | "ayahs";
export interface Settings {
  theme: Theme;
  scale: number; // Quran text size multiplier
  font: QuranFont;
  view: View;
}
export const DEFAULT_SETTINGS: Settings = { theme: "system", scale: 1, font: "hafs", view: "page" };
const isFont = (f: unknown): f is QuranFont => QURAN_FONTS.some((x) => x.id === f);
export const SCALE_MIN = 0.8;
export const SCALE_MAX = 1.6;

export interface LastRead {
  href: string;
  label: string;
}

export function subscribePrefs(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function readPref(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writePref(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage unavailable (private mode, quota): settings just won't persist
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function parseSettings(raw: string | null): Settings {
  try {
    const s = JSON.parse(raw ?? "{}");
    return {
      theme: s.theme === "light" || s.theme === "dark" ? s.theme : "system",
      scale: typeof s.scale === "number" ? Math.min(SCALE_MAX, Math.max(SCALE_MIN, s.scale)) : 1,
      font: isFont(s.font) ? s.font : "hafs",
      view: s.view === "ayahs" ? "ayahs" : "page",
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** Applies settings to <html>. The same logic runs inline before first paint (see layout.tsx). */
export function applySettings(s: Settings) {
  const root = document.documentElement;
  if (s.theme === "system") delete root.dataset.theme;
  else root.dataset.theme = s.theme;
  root.style.setProperty("--quran-scale", String(s.scale));
  if (s.font === "hafs") delete root.dataset.qfont;
  else root.dataset.qfont = s.font;
  if (s.view === "ayahs") root.dataset.view = "ayahs";
  else delete root.dataset.view;
}

export const settingsBootScript = `try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(
  SETTINGS_KEY,
)})||"{}"),r=document.documentElement;if(s.theme==="light"||s.theme==="dark")r.dataset.theme=s.theme;if(typeof s.scale==="number")r.style.setProperty("--quran-scale",String(Math.min(${SCALE_MAX},Math.max(${SCALE_MIN},s.scale))));if(${JSON.stringify(
  QURAN_FONTS.slice(1).map((f) => f.id),
)}.indexOf(s.font)>=0)r.dataset.qfont=s.font;if(s.view==="ayahs")r.dataset.view="ayahs"}catch(e){}`;
