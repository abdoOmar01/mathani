// Helpers for displaying Tanzil Uthmani text and Arabic labels. Shared by server and client code.

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
export const arNum = (n: number) => String(n).replace(/\d/g, (d) => AR_DIGITS[Number(d)]);

// Reader links: a surah's opening, or one ayah, on its mushaf page (ids of the ayahs view; the
// page view finds the same place through data-anchor, see ScrollToHash).
export const surahAnchor = (surah: number) => `s${surah}`;
export const ayahAnchor = (surah: number, ayah: number) => `s${surah}a${ayah}`;
export const surahHref = (surah: number, page: number) => `/page/${page}#${surahAnchor(surah)}`;
export const ayahHref = (surah: number, ayah: number, page: number) => `/page/${page}#${ayahAnchor(surah, ayah)}`;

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

/** End-of-ayah sign with the number inside (rendered by the Quran font). */
export const ayahEnd = (n: number) => `۝${arNum(n)}`;
