// Helpers for displaying Tanzil Uthmani text and Arabic labels. Shared by server and client code.

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
export const arNum = (n: number) => String(n).replace(/\d/g, (d) => AR_DIGITS[Number(d)]);

// Reader links: a surah's opening, or one ayah, on its mushaf page (ids of the ayahs view; the
// page view finds the same place through data-anchor, see ScrollToHash).
export const surahAnchor = (surah: number) => `s${surah}`;
export const ayahAnchor = (surah: number, ayah: number) => `s${surah}a${ayah}`;
export const surahHref = (surah: number, page: number) => `/page/${page}#${surahAnchor(surah)}`;
export const ayahHref = (surah: number, ayah: number, page: number) => `/page/${page}#${ayahAnchor(surah, ayah)}`;
/** An ayah's own page: its tafsir, tajweed, waqf and data (one page for all ayahs, see /ayah). */
export const ayahInfoHref = (surah: number, ayah: number) => `/ayah/?s=${surah}&a=${ayah}`;

export const revelationLabel = (t: string) => (t === "Meccan" ? "مكية" : "مدنية");

export function hizbLabel(quarter: number) {
  const hizb = Math.ceil(quarter / 4);
  const part = ["", "ربع ", "نصف ", "ثلاثة أرباع "][(quarter - 1) % 4];
  return `${part}الحزب ${arNum(hizb)}`;
}

export const WAQF_CODES = new Set(["ۖ", "ۗ", "ۘ", "ۙ", "ۚ", "ۛ", "ۜ"]);
const RUB_EL_HIZB = "۞";
const SAJDA_MARK = "۩";

export type Token =
  | { kind: "word"; text: string; index: number }
  | { kind: "waqf"; code: string; afterWord: number }
  | { kind: "rub" }
  | { kind: "sajda" };

/**
 * Splits an ayah into words and standalone marks. Tanzil writes each pause mark as its own
 * space-separated token right after the word it belongs to (same rule as pipeline/build-db.ts,
 * so `index` matches waqf_marks.word_index).
 */
export function tokenize(text: string): Token[] {
  const out: Token[] = [];
  let index = -1;
  for (const tok of text.split(" ")) {
    if (!tok) continue;
    if (WAQF_CODES.has(tok)) out.push({ kind: "waqf", code: tok, afterWord: index });
    else if (tok === RUB_EL_HIZB) out.push({ kind: "rub" });
    else if (tok === SAJDA_MARK) out.push({ kind: "sajda" });
    else out.push({ kind: "word", text: tok, index: ++index });
  }
  return out;
}

/**
 * The Madinah mushaf font (KFGQPC Uthmanic Script HAFS, the default) encodes some things
 * differently from Tanzil's text, which the other fonts follow:
 * - it draws the end-of-ayah ornament around the digits themselves, so the number goes without ۝
 *   (the sign is drawn by CSS from the number, see .ayah-end in globals.css);
 * - its small round zero (over a silent alef or waw: كَفَرُوا۟) is U+06E0; it has no proper glyph for
 *   Tanzil's U+06DF;
 * - iqlab (tanween before ب) is a single haraka with a small meem, as printed: أَلِيمُۢ, شِقَاقِۭ.
 *   Tanzil keeps the tanween (أَلِيمٌۢ, شِقَاقٍۭ), which the font draws with the meem colliding.
 * Such words are in the page in both forms, and CSS shows the one for the font (.qf-std / .qf-hafs).
 * The text itself, copied or searched, stays Tanzil's.
 */
const ROUND_ZERO = /\u06DF/g;
const IQLAB_TANWEEN = /[\u064B-\u064D](?=[\u06E2\u06ED])/g;
const TANWEEN_TO_HARAKA: Record<string, string> = { "\u064B": "\u064E", "\u064C": "\u064F", "\u064D": "\u0650" };
export function hafsWord(word: string) {
  const hafs = word.replace(ROUND_ZERO, "\u06E0").replace(IQLAB_TANWEEN, (t) => TANWEEN_TO_HARAKA[t]);
  return hafs === word ? undefined : hafs;
}
