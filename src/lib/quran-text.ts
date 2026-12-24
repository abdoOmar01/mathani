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
/** The same page, opened at the tafsir (landOnSection): where a link that says «التفسير» goes. */
export const tafsirHref = (surah: number, ayah: number) => `${ayahInfoHref(surah, ayah)}#tafsir`;

export const revelationLabel = (t: string) => (t === "Meccan" ? "مكية" : "مدنية");

export function hizbLabel(quarter: number) {
  const hizb = Math.ceil(quarter / 4);
  const part = ["", "ربع ", "نصف ", "ثلاثة أرباع "][(quarter - 1) % 4];
  return `${part}الحزب ${arNum(hizb)}`;
}

/** An ayah as a reference names it. */
export interface AyahRef {
  surah: string; // the surah's name
  ayah: number;
}

/** «البقرة: ٢٥٥», «البقرة: ٢٥٥–٢٥٧», «الفلق: ٥ – الناس: ٢». */
export function rangeLabel(from: AyahRef, to: AyahRef) {
  const one = (r: AyahRef) => `${r.surah}: ${arNum(r.ayah)}`;
  if (from.surah !== to.surah) return `${one(from)} – ${one(to)}`;
  return from.ayah === to.ayah ? one(from) : `${one(from)}–${arNum(to.ayah)}`;
}

/** The ayahs being recited, for the bar: «سورة الأعراف · الآيات ٦ إلى ٨», «سورة الأعراف · الآيتان ٦ و٧», «من الفلق ٥ إلى الناس ٢». */
export function recitedLabel(from: AyahRef, to: AyahRef) {
  if (from.surah !== to.surah) return `من ${from.surah} ${arNum(from.ayah)} إلى ${to.surah} ${arNum(to.ayah)}`;
  const ayahs = to.ayah === from.ayah + 1 ? `الآيتان ${arNum(from.ayah)} و${arNum(to.ayah)}` : `الآيات ${arNum(from.ayah)} إلى ${arNum(to.ayah)}`;
  return `سورة ${from.surah} · ${from.ayah === to.ayah ? `الآية ${arNum(from.ayah)}` : ayahs}`;
}

/** Copied text with its reference, naming a riwaya other than Hafs. Ayahs with their numbers in them (`several`) take it in brackets. */
export const quotation = (text: string, ref: string, { several = false, riwaya }: { several?: boolean; riwaya?: string } = {}) =>
  `${text} ${several ? `[${ref}]` : `﴿${ref}﴾`}${riwaya ? ` برواية ${riwaya}` : ""}`;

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
 *   (the sign is drawn by CSS from the number, in this font whichever font the text is in: see
 *   .ayah-end in globals.css);
 * - its small round zero (over a silent alef or waw: كَفَرُوا۟) is U+06E0; it has no proper glyph for
 *   Tanzil's U+06DF;
 * - iqlab (tanween before ب) is a single haraka with a small meem, as printed: أَلِيمُۢ, شِقَاقِۭ.
 *   Tanzil keeps the tanween (أَلِيمٌۢ, شِقَاقٍۭ), which the font draws with the meem colliding.
 * - the open tanween (before a letter it is hidden in or merged into: مُنَزَّلࣱ مِّن) is U+0657, U+065E
 *   and U+0656, which it draws as the open forms; it has no glyph for Unicode's U+08F0–U+08F2. Tanzil
 *   has no open tanween, but the King Fahd Complex's newer Hafs text, which the riwayat are compared
 *   with (Quran.ws's, shown as «حفص:» beside a riwaya's word), writes them so: in this font a tanween
 *   in that encoding came out as nothing, and the letters after it unjoined. The other fonts draw
 *   U+08F0–U+08F2.
 * Such words are in the page in both forms, and CSS shows the one for the font (.qf-std / .qf-hafs).
 * The text itself, copied or searched, stays Tanzil's.
 */
const ROUND_ZERO = /\u06DF/g;
const IQLAB_TANWEEN = /[\u064B-\u064D](?=[\u06E2\u06ED])/g;
const TANWEEN_TO_HARAKA: Record<string, string> = { "\u064B": "\u064E", "\u064C": "\u064F", "\u064D": "\u0650" };
const OPEN_TANWEEN = /[\u08F0-\u08F2]/g;
const OPEN_TANWEEN_IN_HAFS_FONT: Record<string, string> = { "\u08F0": "\u0657", "\u08F1": "\u065E", "\u08F2": "\u0656" };
export function hafsWord(word: string) {
  const hafs = word
    .replace(ROUND_ZERO, "\u06E0")
    .replace(IQLAB_TANWEEN, (t) => TANWEEN_TO_HARAKA[t])
    .replace(OPEN_TANWEEN, (t) => OPEN_TANWEEN_IN_HAFS_FONT[t]);
  return hafs === word ? undefined : hafs;
}

/**
 * Tajweed rules coloured in the reader (Settings.tajweed), letter by letter as a printed tajweed
 * mushaf does; where two overlap on a character, the first in this list wins. The silent letters
 * (hamzat al-wasl, lam shamsiyya, silent alef/waw) are greyed, as in print.
 */
export const READER_TAJWEED_RULES = [
  "madda_necessary",
  "madda_muttasil",
  "madda_munfasil",
  "madda_permissible",
  "madda_normal",
  "iqlab",
  "ikhafa_shafawi",
  "idgham_shafawi",
  "idgham_ghunnah",
  "idgham_wo_ghunnah",
  "idgham_mutajanisayn",
  "idgham_mutaqaribayn",
  "ikhafa",
  "qalaqah",
  "ghunnah",
  "ham_wasl",
  "laam_shamsiyah",
  "slnt",
];
const tajweedRank = new Map(READER_TAJWEED_RULES.map((r, i) => [r, i]));

/** A run of a word's characters in one rule's colour: [start, end (exclusive), rule]. */
export type TajweedRun = [start: number, end: number, rule: string];

/**
 * The coloured runs of each word of an ayah, by word index, from its tajweed places
 * [rule, word_from, word_to, char_from, char_to] (char_from in word_from, char_to in word_to,
 * inclusive) and its words (for their lengths).
 */
export function tajweedRuns(
  places: [rule: string, from: number, to: number, charFrom: number, charTo: number][],
  words: string[],
): Record<number, TajweedRun[]> {
  const ruleAt = new Map<number, (string | undefined)[]>(); // word -> rule of each character
  for (const [rule, from, to, charFrom, charTo] of places) {
    const rank = tajweedRank.get(rule);
    if (rank === undefined) continue;
    for (let w = from; w <= to && w < words.length; w++) {
      const chars = ruleAt.get(w) ?? new Array<string | undefined>(words[w].length);
      ruleAt.set(w, chars);
      const end = w === to ? Math.min(charTo, chars.length - 1) : chars.length - 1;
      for (let c = w === from ? charFrom : 0; c <= end; c++) {
        const had = chars[c];
        if (had === undefined || rank < tajweedRank.get(had)!) chars[c] = rule;
      }
    }
  }
  const out: Record<number, TajweedRun[]> = {};
  for (const [w, chars] of ruleAt) {
    const runs: TajweedRun[] = [];
    chars.forEach((rule, c) => {
      if (!rule) return;
      const last = runs.at(-1);
      if (last && last[2] === rule && last[1] === c) last[1] = c + 1;
      else runs.push([c, c + 1, rule]);
    });
    if (runs.length) out[w] = runs;
  }
  return out;
}
