// The Quran text as the scripts that read books need it: the words of every ayah (Tanzil Uthmani,
// as data/quran.db numbers them), the surah names, and where an ayah a book quotes is.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { RAW_DIR, isWordToken, splitBasmala } from "./common.ts";
import { matchHeadword } from "./gharib.ts";

export interface QuranWords {
  /** Ayah count of each surah (index = surah - 1). */
  counts: number[];
  /** The words of surah:ayah (index = word number in the DB), the basmala of verse 1 left out. */
  of(surah: number, ayah: number): string[] | undefined;
}

function raw(name: string): string {
  const file = join(RAW_DIR, name);
  if (!existsSync(file)) throw new Error(`Missing data/raw/${name}. Run: npm run data:download`);
  return readFileSync(file, "utf8");
}

export function surahNames(): string[] {
  return [...raw("quran-data.xml").matchAll(/<sura index="\d+" ayas="\d+" start="\d+" name="([^"]+)"/g)].map((m) => m[1]);
}

export function quranWords(): QuranWords {
  const counts = [...raw("quran-data.xml").matchAll(/<sura index="(\d+)" ayas="(\d+)"/g)].map((m) => Number(m[2]));
  const words = new Map<string, string[]>();
  for (const line of raw("quran-uthmani.txt").split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const [s, a, text] = line.split("|");
    const [, verse] = splitBasmala(text.trim(), Number(s), Number(a));
    words.set(`${Number(s)}:${Number(a)}`, verse.split(" ").filter(isWordToken));
  }
  return { counts, of: (s, a) => words.get(`${s}:${a}`) };
}

/** The words of the first {…} in a quote, without the braces and anything but letters and vowels. */
function quotedWords(quote: string): string[] {
  const inner = /\{([^}]*)\}?/.exec(quote)?.[1] ?? quote;
  return inner
    .replace(/[^\u0621-\u0652\u0670\u0671 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * The ayah of `surah` that a quote («{وَلِلَّهِ الْمَشْرِقُ وَالْمَغْرِبُ…}», ordinary spelling)
 * comes from, found by its first words: up to six, then fewer, down to two (one for a one-word
 * quote). The ayahs `near` gives (the book's own numbers) are tried first, allowing a quote that
 * leaves out the ayah's first و or ف («{أَقِمِ الصَّلاةَ}» for «وَأَقِمِ ٱلصَّلَوٰةَ»); then every ayah
 * of the surah, strictly, the nearest to `around` first; last, three words or more at the loosest
 * spelling (pipeline/gharib.ts matchHeadword). Null if no ayah has them.
 */
export function locateQuote(
  quote: string,
  surah: number,
  quran: QuranWords,
  near?: [number, number],
  around = near?.[0] ?? 1,
): number | null {
  const q = quotedWords(quote);
  if (!q.length) return null;
  const count = quran.counts[surah - 1] ?? 0;
  const mid = around;
  const order = Array.from({ length: count }, (_, i) => i + 1).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
  const sizes = Array.from({ length: Math.min(q.length, 6) }, (_, i) => Math.min(q.length, 6) - i).filter((n) => n >= Math.min(2, q.length));
  if (near) {
    for (const n of sizes) {
      const head = q.slice(0, n).join(" ");
      for (let a = near[0]; a <= near[1]; a++) if (matchHeadword(head, quran.of(surah, a) ?? [], 0, n < 3)) return a;
    }
  }
  for (const n of sizes) {
    const head = q.slice(0, n).join(" ");
    for (const a of order) if (matchHeadword(head, quran.of(surah, a) ?? [], 0, true)) return a;
  }
  // Last, three words or more at the loosest spelling level («اللاتي» / «وَٱلَّـٰتِى»).
  for (const n of sizes.filter((k) => k >= 3)) {
    const head = q.slice(0, n).join(" ");
    for (const a of order) if (matchHeadword(head, quran.of(surah, a) ?? [], 0, false)) return a;
  }
  return null;
}
