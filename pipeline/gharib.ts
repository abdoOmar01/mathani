// غريب القرآن: the book «السراج في بيان غريب القرآن» (محمد بن عبد العزيز الخضيري) as Shamela
// publishes it (https://shamela.ws/book/14531), parsed once by pipeline/asseraj.ts into the
// committed pipeline/sources/asseraj.json, and, at build time, each headword located among the
// words of its ayah (pipeline/build-db.ts) so the ayah page can highlight it.
// Pure functions only (tested in pipeline/gharib.test.ts).
import { join } from "node:path";
import { ROOT } from "./common.ts";

export const ASSERAJ_FILE = join(ROOT, "pipeline", "sources", "asseraj.json");
export const ASSERAJ_BOOK = 14531;
export const ASSERAJ_PAGES = 428;
export const asserajPageUrl = (page: number) => `https://shamela.ws/book/${ASSERAJ_BOOK}/${page}`;

/** One explained word (or phrase) of an ayah, in the book's order. */
export type GharibEntry = [surah: number, ayah: number, headword: string, meaning: string];

export interface AsserajFile {
  source: { title: string; author: string; edition: string; url: string; fetchedAt: string };
  entries: GharibEntry[];
}

// ---------- parsing a Shamela page ----------

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const toInt = (s: string) => Number(s.replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d))));

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const unescape = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTITIES[e.toLowerCase()] ?? m),
  );

/** The lines of a page's text (div.nass), tags removed, in order. */
export function pageLines(html: string): string[] {
  const start = html.indexOf('<div class="nass');
  if (start < 0) return [];
  const loader = html.indexOf('id="appended_pages"', start);
  const end = loader < 0 ? html.length : html.lastIndexOf("<", loader);
  return html
    .slice(start, end)
    .replace(/<a href="#p\d+"[^>]*>[\s\S]*?<\/a>/g, "") // the copy-paragraph buttons
    .split(/<\/p>|<br\s*\/?>|<hr[^>]*>/)
    .map((l) => unescape(l.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export interface PageParse {
  /** The surah the page ends in (a page may open a new one with its header line). */
  surah: number;
  entries: GharibEntry[];
  /** Lines that look like entries but are not usable (no surah yet, bad shape), to report. */
  rejected: string[];
  /** Entries not tied to an ayah (the isti'adha in al-Fatiha, marked *). */
  unnumbered: string[];
}

const HEADER = /^ترتيبها ([٠-٩\d]+) \.\.\./;
const ENTRY = /^\(([٠-٩\d]+)\) \.\.\. (.+?) \.\.\. (.+)$/;
const STAR = /^\* \.\.\. /;

/**
 * Parses one page of the book: header lines «ترتيبها ٢ ... سُورَةُ البَقَرَة ... آياتها ٢٨٦» set the
 * surah, entry lines «(٣٠) ... {وَيَسْفِكُ} ... يُرِيقُ.» give an ayah, its headword (the braces
 * dropped) and the meaning. Everything else (the introduction, column titles, footnotes) is skipped.
 */
export function parseAsserajPage(html: string, surahSoFar: number): PageParse {
  const out: PageParse = { surah: surahSoFar, entries: [], rejected: [], unnumbered: [] };
  for (const line of pageLines(html)) {
    const h = HEADER.exec(line);
    if (h) {
      out.surah = toInt(h[1]);
      continue;
    }
    if (STAR.test(line)) {
      out.unnumbered.push(line);
      continue;
    }
    const m = ENTRY.exec(line);
    if (!m) {
      if (/^\([٠-٩\d]+\) \.\.\./.test(line)) out.rejected.push(line);
      continue;
    }
    const headword = m[2].trim().replace(/^\{\s*/, "").replace(/\s*\}$/, "").trim();
    const meaning = m[3].trim();
    if (!out.surah || !headword || !meaning || /[{}]/.test(headword)) {
      out.rejected.push(line);
      continue;
    }
    out.entries.push([out.surah, toInt(m[1]), headword, meaning]);
  }
  return out;
}

// ---------- locating a headword in its ayah ----------

/**
 * Spellings compared, from strict to loose, word by word. The book writes headwords in ordinary
 * (imla'i) spelling with full vowels; the ayah is Tanzil's Uthmani text. All levels drop vowels and
 * Quranic marks and unify the alef/ya/ta-marbuta variants; then:
 * 0. as is;
 * 1. without alefs (the Uthmani rasm often omits or adds them: «ٱلرَّحْمَٰنِ», «يَٰٓأَيُّهَا»);
 * 2. also without hamzas, on a seat or not («يَؤُوسًا» / «يَـُٔوسًا», «رِئْيًا» / «رِءْيًا»);
 * 3. without any long vowel or hamza (الصلوة / الصلاة), doubled letters as one («ٱلَّيْلِ») and a
 *    final ta as open or tied (بقية / «بَقِيَّتُ»), for headwords with 2+ letters left.
 */
const MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
// Inside a word the Uthmani text writes the long a of «مأواكم», «افتراه» as ى with a dagger alef
// («مَأْوَىٰكُمُ», «ٱفْتَرَىٰهُ»); at the end of a word the book writes ى too («على» / «عَلَىٰٓ»).
const INNER_ALEF_MAQSURA = /ى\u0670(?=[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u0640]*[\u0621-\u064A])/g;
// Two marks spell a letter the text means: a small sin over sad is read sin («بَصْۜطَةً» = بسطة), a
// small high ya is a ya («وَلِـِّۧىَ» = وليي).
const base = (s: string) =>
  s
    .replace(/ص[\u064B-\u065F]*\u06DC/g, "س")
    .replace(/\u06E7/g, "ي")
    .replace(INNER_ALEF_MAQSURA, "ا")
    .replace(MARKS, "")
    .replace(/[ٱأإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\u0621-\u064A]/g, "");
const unseat = (s: string) => s.replace(/ؤ/g, "و").replace(/ئ/g, "ي");
const LEVELS: ((word: string) => string)[] = [
  (w) => unseat(base(w)),
  (w) => unseat(base(w)).replace(/ا/g, ""),
  (w) => base(w).replace(/[اءؤئ]/g, ""),
  (w) =>
    base(w)
      .replace(/[اويءؤئ]/g, "")
      .replace(/(.)\1+/g, "$1")
      .replace(/[هت]$/, "ت"),
];

/**
 * The words of `words` (an ayah's Tanzil words) that spell `headword`: [first, last], or null.
 * The headword may be split into words differently from the ayah («يا أيها» / «يَٰٓأَيُّهَا»), so
 * runs of words are compared with spaces removed. Whole runs are tried first, at every spelling
 * level; only then a run that ends with the headword after a prefix of one or two letters (a word
 * quoted without its و, ف or ب). At each level the search starts at `from` (just after the ayah's
 * previous headword: the book follows the ayah's order) and wraps around.
 * `strict`: whole runs only, without the loosest spelling level.
 */
export function matchHeadword(headword: string, words: string[], from = 0, strict = false): [number, number] | null {
  const n = words.length;
  if (!n) return null;
  const tokens = headword.split(/\s+/).filter(Boolean);
  const order = Array.from({ length: n }, (_, i) => (from + i) % n);
  const levels = strict ? LEVELS.slice(0, -1) : LEVELS;
  for (const prefixed of strict ? [false] : [false, true]) {
    for (const [level, norm] of levels.entries()) {
      const h = tokens.map(norm).join("");
      if (h.length < (level === LEVELS.length - 1 || prefixed ? 2 : 1)) continue;
      const w = words.map(norm);
      for (const i of order) {
        let s = "";
        for (let j = i; j < n && j <= i + tokens.length + 1; j++) {
          s += w[j];
          const extra = s.length - h.length;
          if (prefixed ? extra >= 1 && extra <= 2 && extra < w[i].length && s.endsWith(h) : s === h) return [i, j];
          if (extra >= (prefixed ? 2 : 0)) break;
        }
      }
    }
  }
  return null;
}

/**
 * Where an entry of the book goes: its ayah and words. The book now and then numbers a word one
 * ayah off («لَنَفِدَ» under 18:108 for 18:109), so a headword missing from its ayah is looked for,
 * strictly, in the next and then the previous ayah of the surah, and listed there if found.
 * `wordsOf(ayah)` gives an ayah's words (undefined past the surah), `from(ayah)` where to start.
 */
export function placeEntry(
  ayah: number,
  headword: string,
  wordsOf: (ayah: number) => string[] | undefined,
  from: (ayah: number) => number,
): { ayah: number; at: [number, number] | null } {
  const at = matchHeadword(headword, wordsOf(ayah) ?? [], from(ayah));
  if (at) return { ayah, at };
  for (const other of [ayah + 1, ayah - 1]) {
    const words = wordsOf(other);
    const near = words && matchHeadword(headword, words, from(other), true);
    if (near) return { ayah: other, at: near };
  }
  return { ayah, at: null };
}
