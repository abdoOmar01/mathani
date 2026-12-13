// Reader preferences in localStorage, readable via useSyncExternalStore and kept in sync across
// components (same tab) and tabs.

export const SETTINGS_KEY = "reader-settings";
export const LAST_READ_KEY = "last-read";
const CHANGE_EVENT = "reader-prefs-change";

export type Theme = "system" | "light" | "dark";
export interface Settings {
  theme: Theme;
  scale: number; // Quran text size multiplier
}
export const DEFAULT_SETTINGS: Settings = { theme: "system", scale: 1 };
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
}

export const settingsBootScript = `try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(
  SETTINGS_KEY,
)})||"{}"),r=document.documentElement;if(s.theme==="light"||s.theme==="dark")r.dataset.theme=s.theme;if(typeof s.scale==="number")r.style.setProperty("--quran-scale",String(Math.min(${SCALE_MAX},Math.max(${SCALE_MIN},s.scale))))}catch(e){}`;
