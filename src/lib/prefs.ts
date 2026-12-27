// Reader preferences in localStorage, readable via useSyncExternalStore and kept in sync across
// components (same tab) and tabs.
import { isReciter, type ReciterId } from "./reciters.ts";

export const SETTINGS_KEY = "reader-settings";
export const LAST_READ_KEY = "last-read";
export const CHANGE_EVENT = "reader-prefs-change";

export type Theme = "system" | "light" | "dark" | "sepia";
const FORCED_THEMES = ["light", "dark", "sepia"] as const;
/** The browser bar's colour (meta theme-color) for a theme the reader picked, as its --background. */
export const THEME_COLORS: Record<(typeof FORCED_THEMES)[number], string> = {
  light: "#fbf8f1",
  dark: "#121513",
  sepia: "#f3ead6",
};
const THEME_META_ID = "theme-color-override";
// The override also carries a `property`, which browsers ignore. React looks for its own meta tags in
// <head> by content, name and property (not by id or media): without it, it took the override for
// layout.tsx's tag of the same colour, and removed it at the next page, leaving the system's colour.
const THEME_META_NAME = "theme-color";
/** Fonts for the Quran text (loaded in layout.tsx, selected in globals.css by html[data-qfont]). */
export const QURAN_FONTS = [
  { id: "hafs", label: "مصحف المدينة" },
  { id: "amiri", label: "أميري قرآن" },
  { id: "scheherazade", label: "شهرزاد" },
  { id: "naskh", label: "نسخ" },
] as const;
export type QuranFont = (typeof QURAN_FONTS)[number]["id"];
/**
 * The riwaya the reader reads in (html[data-riwaya]): with one other than Hafs, the mushaf pages open
 * that riwaya's own mushaf (/riwaya/, see RiwayaRedirect) and the ayah page shows its text too. The
 * keys of pipeline/riwayat.ts RIWAYAT, less those only compared there (a test keeps them equal). These are
 * the riwayat with a recitation (src/lib/reciters.ts).
 */
export const RIWAYAT = [
  { id: "hafs", label: "حفص عن عاصم" },
  { id: "warsh", label: "ورش عن نافع" },
  { id: "qalun", label: "قالون عن نافع" },
  { id: "duri", label: "الدوري عن أبي عمرو" },
] as const;
export type RiwayaKey = (typeof RIWAYAT)[number]["id"];
const isRiwaya = (r: unknown): r is RiwayaKey => RIWAYAT.some((x) => x.id === r);
/** How the reader shows a page: the 15 mushaf lines, or its ayahs one per row (html[data-view]). */
export type View = "page" | "ayahs";
export interface Settings {
  theme: Theme;
  scale: number; // Quran text size multiplier
  font: QuranFont;
  view: View;
  /** Keep the screen on while reading (Screen Wake Lock, see ReaderChrome). */
  awake: boolean;
  /** Colour the tajweed rules in the reader's text (html[data-tjcolor]). */
  tajweed: boolean;
  /** Underline the غريب words in the Quran text; a tap shows their meaning (html[data-gharib], GharibPopup). */
  gharib: boolean;
  /** Underline the words other ayahs share (المتشابه اللفظي); a tap lists the places (html[data-mutashabih], GharibPopup). */
  mutashabih: boolean;
  /** The riwaya the reader reads in (html[data-riwaya]; see RIWAYAT). */
  riwaya: RiwayaKey;
  /** In another riwaya, mark the words it reads differently by its usul too, not only by farsh (off: html[data-nousul]). */
  usul: boolean;
  /** Who recites (AudioPlayer), where he recorded the riwaya read in (recordingFor). */
  reciter: ReciterId;
  /** Mark each word as it is recited, where the recording's words are timed (WordHighlight). */
  words: boolean;
  /** How fast it is recited, of SPEEDS. */
  speed: number;
}
export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5];
export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  scale: 1,
  font: "hafs",
  view: "page",
  awake: false,
  tajweed: false,
  gharib: false,
  mutashabih: false,
  riwaya: "hafs",
  usul: true,
  reciter: "husary",
  words: true,
  speed: 1,
};
const isFont = (f: unknown): f is QuranFont => QURAN_FONTS.some((x) => x.id === f);
export const SCALE_MIN = 0.8;
export const SCALE_MAX = 1.6;

export interface LastRead {
  href: string;
  label: string;
  /** When it was come to (ms); 0 if saved before this was kept. */
  at: number;
}

export function parseLastRead(raw: string | null): LastRead | null {
  try {
    const r = JSON.parse(raw ?? "null") as Partial<LastRead> | null;
    if (!r || typeof r.href !== "string" || !r.href.startsWith("/") || typeof r.label !== "string") return null;
    return { href: r.href, label: r.label, at: typeof r.at === "number" ? r.at : 0 };
  } catch {
    return null;
  }
}

/** The same place opened again keeps its time: a page left open here is not later than what was since read on another device. */
export function saveLastRead(href: string, label: string) {
  if (parseLastRead(readPref(LAST_READ_KEY))?.href !== href) writePref(LAST_READ_KEY, JSON.stringify({ href, label, at: Date.now() }));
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
      theme: FORCED_THEMES.includes(s.theme) ? s.theme : "system",
      scale: typeof s.scale === "number" ? Math.min(SCALE_MAX, Math.max(SCALE_MIN, s.scale)) : 1,
      font: isFont(s.font) ? s.font : "hafs",
      view: s.view === "ayahs" ? "ayahs" : "page",
      awake: s.awake === true,
      tajweed: s.tajweed === true,
      gharib: s.gharib === true,
      mutashabih: s.mutashabih === true,
      riwaya: isRiwaya(s.riwaya) ? s.riwaya : "hafs",
      usul: s.usul !== false,
      reciter: isReciter(s.reciter) ? s.reciter : "husary",
      words: s.words !== false,
      speed: SPEEDS.includes(s.speed) ? s.speed : 1,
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
  if (s.tajweed) root.dataset.tjcolor = "";
  else delete root.dataset.tjcolor;
  if (s.gharib) root.dataset.gharib = "";
  else delete root.dataset.gharib;
  if (s.mutashabih) root.dataset.mutashabih = "";
  else delete root.dataset.mutashabih;
  if (s.riwaya === "hafs") delete root.dataset.riwaya;
  else root.dataset.riwaya = s.riwaya;
  if (s.usul) delete root.dataset.nousul;
  else root.dataset.nousul = "";
  // A picked theme overrides the browser bar's colour (layout.tsx's theme-color follows the system):
  // the first matching meta theme-color wins, so the override goes first in <head>.
  let meta = document.getElementById(THEME_META_ID) as HTMLMetaElement | null;
  if (s.theme === "system") meta?.remove();
  else {
    if (!meta) {
      meta = document.createElement("meta");
      meta.id = THEME_META_ID;
      meta.name = THEME_META_NAME;
      meta.setAttribute("property", THEME_META_NAME);
      document.head.prepend(meta);
    }
    meta.content = THEME_COLORS[s.theme];
  }
}

export const settingsBootScript = `try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(
  SETTINGS_KEY,
)})||"{}"),r=document.documentElement,c=${JSON.stringify(THEME_COLORS)}[s.theme];if(c){r.dataset.theme=s.theme;var m=document.createElement("meta");m.id=${JSON.stringify(
  THEME_META_ID,
)};m.name=${JSON.stringify(THEME_META_NAME)};m.setAttribute("property",m.name);m.content=c;document.head.prepend(m)}if(typeof s.scale==="number")r.style.setProperty("--quran-scale",String(Math.min(${SCALE_MAX},Math.max(${SCALE_MIN},s.scale))));if(${JSON.stringify(
  QURAN_FONTS.slice(1).map((f) => f.id),
)}.indexOf(s.font)>=0)r.dataset.qfont=s.font;if(s.view==="ayahs")r.dataset.view="ayahs";if(s.tajweed===true)r.dataset.tjcolor="";if(s.gharib===true)r.dataset.gharib="";if(s.mutashabih===true)r.dataset.mutashabih="";if(s.usul===false)r.dataset.nousul="";if(${JSON.stringify(
  RIWAYAT.slice(1).map((x) => x.id),
)}.indexOf(s.riwaya)>=0)r.dataset.riwaya=s.riwaya}catch(e){}`;
