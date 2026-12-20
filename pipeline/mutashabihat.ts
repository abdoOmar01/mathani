// المتشابه اللفظي: the places where two ayahs share their wording, exactly or nearly, found in the
// Tanzil text itself (no outside source). Each place is a span of words in one ayah and a span in
// the other, with the words in either span that differ (a word changed, added or dropped, or the
// same word with و for ف). Spans that are the same word for word in many places (a refrain such
// as «فَبِأَيِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ») are kept once, as a group, instead of as every pair.
//
// The words are those of data/quran.db (pipeline/quote.ts quranWords: Tanzil Uthmani, the basmala
// of verse 1 left out), numbered from 0.

import { join } from "node:path";
import { ROOT } from "./common.ts";
import { matchHeadword } from "./gharib.ts";
import { bare } from "./nuzul.ts";
import type { QuranWords } from "./quote.ts";
import { toInt } from "./shamela.ts";

// ---------- comparing words ----------

const MARKS = /[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u0640]/g;

/**
 * A word as it is compared: its letters, without vowels and Quranic marks, the dagger alef
 * written as an alef (so «قَٰتِلُواْ» and «قَتَلُوا» stay apart) but at the end of a word after ى
 * («عَلَىٰ»), the forms of alef, ya and
 * ta-marbuta unified, and the alef a final waw takes («ءَامَنُواْ») dropped.
 */
export function wordKey(word: string): string {
  return word
    .replace(/ى\u0670(?=[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u0640]*$)/, "ى")
    .replace(/\u0670/g, "ا")
    .replace(MARKS, "")
    .replace(/[ٱأإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/وا$/, "و")
    .replace(/[^\u0621-\u064A]/g, "");
}

/** The word without a leading و or ف: «وَقَٰتِلُواْ» and «فَقَٰتِلُواْ» are a near match. */
const stem = (key: string) => (key.length > 2 && /^[وف]/.test(key) ? key.slice(1) : key);

// Words so common that a run made only of them is no reason to compare two ayahs. Compared without
// their alefs, which the Uthmani text writes or leaves out («هَـٰذَا», «ذَٰلِكَ»).
const commonKey = (key: string) => key.replace(/ا/g, "");
const COMMON = new Set(
  [
    "من", "في", "ان", "الي", "علي", "عن", "ما", "لا", "لم", "لن", "قد", "ثم", "او", "ام", "بل", "اذا", "اذ",
    "الذين", "الذي", "التي", "هو", "هم", "هي", "انه", "انهم", "كان", "كانو", "به", "بها", "لهم", "له", "لكم",
    "منهم", "منه", "فيها", "فيه", "عليهم", "عليه", "ذلك", "هذا", "قال", "قالو", "قل", "يا", "ولا", "وما", "ومن",
    "فان", "وان", "ان", "كل", "الا", "ولكن", "لكن", "مع", "حتي", "لو", "لما", "اولئك", "انا", "نحن", "انتم",
  ].map((w) => commonKey(wordKey(w))),
);
export const isCommon = (key: string) => COMMON.has(commonKey(key)) || COMMON.has(commonKey(stem(key)));

// ---------- aligning two ayahs ----------

/** How two words compare: the same, the same but for a leading و/ف, or different. */
const EXACT = 2;
const NEAR = 1;
const compare = (a: string, b: string) => (a === b ? EXACT : stem(a) === stem(b) ? NEAR : 0);

/**
 * The words two ayahs have in common, in order (a longest common subsequence where a near match
 * counts a little less than an exact one): [index in a, index in b, EXACT or NEAR], ascending.
 */
export function align(a: string[], b: string[]): [number, number, number][] {
  const n = a.length;
  const m = b.length;
  // score[i][j]: the best alignment of a[i..] and b[j..], exact matches weighing 2, near ones 1.
  const score = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const c = compare(a[i], b[j]);
      score[i][j] = Math.max(score[i + 1][j], score[i][j + 1], c ? score[i + 1][j + 1] + c : 0);
    }
  }
  const out: [number, number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    const c = compare(a[i], b[j]);
    if (c && score[i][j] === score[i + 1][j + 1] + c) {
      out.push([i, j, c]);
      i++;
      j++;
    } else if (score[i + 1][j] >= score[i][j + 1]) i++;
    else j++;
  }
  return out;
}

/** A place two ayahs share: a span of words in each, and the words of each span that differ. */
export interface Shared {
  a: [number, number];
  b: [number, number];
  /** Words of a's span (indexes) not matched exactly in b's, and the same for b. */
  diffA: number[];
  diffB: number[];
  /** Words matched exactly. */
  same: number;
}

export interface Thresholds {
  /** The shortest run of exactly matching words, one after the other in both ayahs, that makes a place. */
  run: number;
  /** The largest gap (in either ayah) between two matched words of one place. */
  gap: number;
  /** The share of a span's words that must match (exactly or nearly), in each ayah. */
  cover: number;
}
export const THRESHOLDS: Thresholds = { run: 3, gap: 2, cover: 0.7 };

/**
 * The places two ayahs share (`a`, `b`: their word keys). Matched words are joined into a place
 * while the gaps between them stay small; a place counts if it has a run of `run` exact matches
 * that are not all common words, and enough of each span matches. Its differences are the words
 * inside either span that are not matched exactly.
 */
export function sharedPlaces(a: string[], b: string[], t: Thresholds = THRESHOLDS): Shared[] {
  const matches = align(a, b);
  const out: Shared[] = [];
  let start = 0;
  for (let k = 1; k <= matches.length; k++) {
    const prev = matches[k - 1];
    const next = matches[k];
    if (next && next[0] - prev[0] - 1 <= t.gap && next[1] - prev[1] - 1 <= t.gap) continue;
    const group = matches.slice(start, k);
    start = k;
    const place = toPlace(group, a, t);
    if (place) out.push(place);
  }
  return out;
}

function toPlace(group: [number, number, number][], a: string[], t: Thresholds): Shared | null {
  // Some run of exact matches, next to each other in both ayahs, must be long enough and not made
  // of common words: `t.run` words with two that are not common, or one word more with one.
  let ok = false;
  let run = 0;
  let content = 0;
  for (let k = 0; k < group.length && !ok; k++) {
    const [i, j, c] = group[k];
    if (c !== EXACT) {
      run = content = 0;
      continue;
    }
    const joined = k > 0 && group[k - 1][2] === EXACT && group[k - 1][0] === i - 1 && group[k - 1][1] === j - 1;
    if (!joined) run = content = 0;
    run++;
    if (!isCommon(a[i])) content++;
    ok = (run >= t.run && content >= 2) || (run > t.run && content >= 1);
  }
  // Or, with a word between them, runs of two or more that make four words, three not common
  // («وَمَا ٱلْحَيَوٰةُ ٱلدُّنْيَآ إِلَّا لَعِبٌ وَلَهْوٌ» / «أَنَّمَا ٱلْحَيَوٰةُ ٱلدُّنْيَا لَعِبٌ وَلَهْوٌ»).
  if (!ok) {
    const paired = group.filter(([i, j, c], k) => {
      if (c !== EXACT) return false;
      const next = (d: number) => group[k + d]?.[2] === EXACT && group[k + d][0] === i + d && group[k + d][1] === j + d;
      return next(1) || next(-1);
    });
    ok = paired.length >= 4 && paired.filter(([i]) => !isCommon(a[i])).length >= 3;
  }
  if (!ok) return null;
  // Trim near matches at the ends: a place starts and ends on words that are the same.
  let lo = 0;
  let hi = group.length - 1;
  while (group[lo][2] !== EXACT) lo++;
  while (group[hi][2] !== EXACT) hi--;
  const g = group.slice(lo, hi + 1);
  const spanA: [number, number] = [g[0][0], g[g.length - 1][0]];
  const spanB: [number, number] = [g[0][1], g[g.length - 1][1]];
  const lenA = spanA[1] - spanA[0] + 1;
  const lenB = spanB[1] - spanB[0] + 1;
  if (g.length / lenA < t.cover || g.length / lenB < t.cover) return null;
  const exactA = new Set(g.filter((x) => x[2] === EXACT).map((x) => x[0]));
  const exactB = new Set(g.filter((x) => x[2] === EXACT).map((x) => x[1]));
  const range = ([lo, hi]: [number, number]) => Array.from({ length: hi - lo + 1 }, (_, k) => lo + k);
  return {
    a: spanA,
    b: spanB,
    diffA: range(spanA).filter((i) => !exactA.has(i)),
    diffB: range(spanB).filter((j) => !exactB.has(j)),
    same: exactA.size,
  };
}

// ---------- every ayah ----------

export interface AyahWords {
  surah: number;
  ayah: number;
  words: string[];
}

/** A place two ayahs share (the ayahs by their index in the list given to findSimilar). */
export interface Pair extends Shared {
  x: number;
  y: number;
}

/** A span the same word for word in `places.length` places (3 or more): a refrain or a formula. */
export interface Group {
  /** The words' keys, joined with spaces. */
  key: string;
  places: [ayah: number, from: number, to: number][];
}

export interface Similar {
  pairs: Pair[];
  groups: Group[];
}

/**
 * Runs of `run` word keys seen in more ayahs than this are formulas («يَٰٓأَيُّهَا ٱلَّذِينَ
 * ءَامَنُواْ»): they don't make two ayahs candidates by themselves (a longer shared span has rarer
 * runs too).
 */
export const MAX_SEED_AYAHS = 60;

/**
 * Every place where two ayahs share their wording. Candidates are the pairs of ayahs with a run of
 * `t.run` word keys in common (not all common words, not a formula); each is aligned whole. An
 * ayah is not compared with itself. Exact spans found in 3 or more places become groups, and their
 * pairs are dropped, unless a pair also differs somewhere (then it is kept, as a near match).
 */
export function findSimilar(ayahs: AyahWords[], t: Thresholds = THRESHOLDS): Similar {
  const keys = ayahs.map((a) => a.words.map(wordKey));
  const seeds = new Map<string, Set<number>>();
  keys.forEach((k, x) => {
    for (let i = 0; i + t.run <= k.length; i++) {
      const run = k.slice(i, i + t.run);
      if (run.every(isCommon)) continue;
      const s = run.join(" ");
      let set = seeds.get(s);
      if (!set) seeds.set(s, (set = new Set()));
      set.add(x);
    }
  });
  // Two words not common are a seed too, when rarer (a gap may split a shared span in runs of two).
  keys.forEach((k, x) => {
    for (let i = 0; i + 2 <= k.length; i++) {
      if (isCommon(k[i]) || isCommon(k[i + 1])) continue;
      const s = `${k[i]} ${k[i + 1]}`;
      let set = seeds.get(s);
      if (!set) seeds.set(s, (set = new Set()));
      set.add(x);
    }
  });
  const candidates = new Set<number>();
  const n = ayahs.length;
  for (const set of seeds.values()) {
    if (set.size < 2 || set.size > MAX_SEED_AYAHS) continue;
    const list = [...set];
    for (let p = 0; p < list.length; p++) for (let q = p + 1; q < list.length; q++) candidates.add(Math.min(list[p], list[q]) * n + Math.max(list[p], list[q]));
  }

  const all: Pair[] = [];
  for (const c of [...candidates].sort((p, q) => p - q)) {
    const x = Math.floor(c / n);
    const y = c % n;
    for (const s of sharedPlaces(keys[x], keys[y], t)) all.push({ x, y, ...s });
  }

  // Exact spans: the same keys in both ayahs, no differences.
  const exact = new Map<string, Map<string, [number, number, number]>>();
  for (const p of all) {
    if (p.diffA.length || p.diffB.length) continue;
    const key = keys[p.x].slice(p.a[0], p.a[1] + 1).join(" ");
    let places = exact.get(key);
    if (!places) exact.set(key, (places = new Map()));
    places.set(`${p.x}:${p.a[0]}`, [p.x, p.a[0], p.a[1]]);
    places.set(`${p.y}:${p.b[0]}`, [p.y, p.b[0], p.b[1]]);
  }
  const groups: Group[] = [];
  const inGroup = new Set<string>();
  for (const [key, places] of exact) {
    if (places.size < 3) continue;
    groups.push({ key, places: [...places.values()].sort((p, q) => p[0] - q[0] || p[1] - q[1]) });
    inGroup.add(key);
  }
  const pairs = all.filter((p) => p.diffA.length || p.diffB.length || !inGroup.has(keys[p.x].slice(p.a[0], p.a[1] + 1).join(" ")));
  return { pairs, groups };
}

// ---------- al-Karmani's «البرهان في توجيه متشابه القرآن» ----------
//
// The book (Shamela 3580) goes surah by surah («سُورَة الْبَقَرَة» on a line of its own), in
// numbered items («١١ - قَوْله {اسكن أَنْت وزوجك الْجنَّة وكلا} بِالْوَاو وَفِي الْأَعْرَاف {فكلا}
// بِالْفَاءِ…»). It quotes the ayahs in braces, in ordinary spelling, and names the surah of each
// other place before quoting it («وَفِي الْأَعْرَاف», «فِي هَذِه السُّورَة», «وفيها»).


export const KARMANI_BOOK = 3580;
export const KARMANI_PAGES = 195;
export const KARMANI_FILE = join(ROOT, "pipeline", "sources", "karmani.json");

/** A page of the book: its Shamela id, printed number and lines (pipeline/shamela.ts pageParts). */
export interface KarmaniPage {
  id: number;
  printed: number;
  lines: string[];
}

/** An item as the book gives it: its number, surah, text and where it starts. */
export interface RawItem {
  seq: number;
  surah: number;
  text: string;
  page: number;
  printed: number;
}

// Names the book gives some surahs (bare, as pipeline/nuzul.ts `bare`).
const BOOK_NAMES: Record<string, number> = {
  [bare("المؤمنين")]: 23,
  [bare("القتال")]: 47,
  [bare("ألم نشرح")]: 94,
  [bare("الم نشرح")]: 94,
  [bare("بني إسرائيل")]: 17,
  [bare("حم السجدة")]: 41,
  [bare("الم السجدة")]: 32,
  [bare("تنزيل السجدة")]: 32,
  [bare("حم عسق")]: 42,
  [bare("المؤمن")]: 40,
  [bare("الملائكة")]: 35,
  [bare("تبارك")]: 67,
  [bare("الملك")]: 67,
  [bare("ن")]: 68,
  [bare("القلم")]: 68,
  [bare("سأل سائل")]: 70,
  [bare("هل أتى")]: 76,
  [bare("الدهر")]: 76,
  [bare("عم")]: 78,
  [bare("اقرأ")]: 96,
  [bare("لم يكن")]: 98,
  [bare("تبت")]: 111,
  [bare("الإخلاص")]: 112,
  [bare("سبأ")]: 34,
  [bare("إبراهيم")]: 14,
  [bare("براءة")]: 9,
  [bare("حم المؤمن")]: 40,
};

/** The surah a name gives (Tanzil's names, the book's own), exactly, or 0. */
export function surahNamed(name: string, names: string[]): number {
  const b = bare(name);
  if (!b) return 0;
  if (BOOK_NAMES[b]) return BOOK_NAMES[b];
  const i = names.findIndex((n) => bare(n) === b);
  return i + 1;
}

/** A slip of Shamela's text, set right before parsing: `from` → `to` on page `page`. */
export interface TextFix {
  page: number;
  from: string;
  to: string;
}

/** Shamela's slips that break the parse. */
export const KARMANI_FIXES: TextFix[] = [
  // Item 554 (al-Mutaffifin) is typed «٥٤٤».
  { page: 185, from: "٥٤٤ - قَوْله {كلا إِن كتاب الْفجار", to: "٥٥٤ - قَوْله {كلا إِن كتاب الْفجار" },
];

/** Items under a surah whose heading Shamela leaves out: item 557 is al-Buruj's. */
export const KARMANI_SURAH_BY_HAND: Record<number, number> = { 557: 85 };

const ITEM = /(?:^|\s)([٠-٩]+)\s*-\s*/g;

/**
 * The book's items, in order. A line «سورة <name>» naming a surah starts it; an item starts at
 * «<number> -», where the number is the next one (or skips one: the book misses a few), so that a
 * number inside the text is not taken for one. Lines are joined with spaces (Shamela breaks them
 * anywhere, even inside a quote).
 */
export function parseKarmani(
  pages: KarmaniPage[],
  names: string[],
  fixes: TextFix[] = [],
  surahByHand: Record<number, number> = {},
): { items: RawItem[]; skipped: number[] } {
  const items: RawItem[] = [];
  const skipped: number[] = [];
  let surah = 0;
  let last = 0;
  let current: RawItem | null = null;
  for (const page of pages) {
    for (const original of page.lines) {
      const line = fixes.filter((f) => f.page === page.id).reduce((l, f) => l.replace(f.from, f.to), original);
      const heading = /^سُ?و?رَ?ة?\S*\s+(.+)$/.exec(line);
      if (heading && line.split(/\s+/).length <= 4 && /^سُ?ورَ?ة/.test(line)) {
        const s = surahNamed(heading[1], names);
        if (s) {
          surah = s;
          if (current) current = null;
          continue;
        }
      }
      let rest = line;
      ITEM.lastIndex = 0;
      for (let m = ITEM.exec(rest); m; m = ITEM.exec(rest)) {
        const n = toInt(m[1]);
        if (n !== last + 1 && n !== last + 2) continue;
        if (n === last + 2) skipped.push(last + 1);
        const before = rest.slice(0, m.index).trim();
        if (current && before) current.text += ` ${before}`;
        current = { seq: n, surah: surahByHand[n] ?? surah, text: "", page: page.id, printed: page.printed };
        items.push(current);
        last = n;
        rest = rest.slice(m.index + m[0].length);
        ITEM.lastIndex = 0;
      }
      if (current) current.text = `${current.text} ${rest}`.trim();
    }
  }
  // The last pages quote in parentheses: «(تبت يدا) وَبعده (وَتب)».
  for (const i of items) if (!i.text.includes("{")) i.text = i.text.replace(/\(([^()]+)\)/g, "{$1}");
  return { items, skipped };
}

// ---------- the places an item quotes ----------

/** A quote of an item: its text, and where it is (null if it could not be placed). */
export interface Quote {
  text: string;
  /** Where in the item's text the quote is ({…} included). */
  at: [number, number];
  place: [surah: number, ayah: number, from: number, to: number] | null;
}

/** The surah each quote of a text is said to be in: a surah, or null for "elsewhere". */
export function quoteSurahs(text: string, surah: number, names: string[]): { text: string; at: [number, number]; surah: number | null }[] {
  const out: { text: string; at: [number, number]; surah: number | null }[] = [];
  let target: number | null = surah;
  let named: number | null = null;
  const tokens = [...text.matchAll(/\{[^}]*\}|[^\s{}]+/g)];
  for (let k = 0; k < tokens.length; k++) {
    const tok = tokens[k][0];
    const at: [number, number] = [tokens[k].index, tokens[k].index + tok.length];
    if (tok.startsWith("{")) {
      out.push({ text: tok.slice(1, -1).trim(), at, surah: target });
      continue;
    }
    const w = bare(tok);
    if (w === "في" || w === "وفي" || w === "ففي") {
      // «في هذه السورة», «في سورة البقرة», «في البقرة», «في آل عمران», «في غيرها»
      const next = tokens.slice(k + 1, k + 4).map((t) => t[0]);
      if (next[0] && bare(next[0]) === "هذه" && next[1] && bare(next[1]) === "سوره") {
        target = named = surah;
        continue;
      }
      const from = next[0] && bare(next[0]) === "سوره" ? 1 : 0;
      for (const n of [2, 1]) {
        const name = next.slice(from, from + n).join(" ");
        if (name.includes("{")) continue;
        const s = surahNamed(name, names);
        if (s) {
          target = named = s;
          break;
        }
      }
      if (next[0] && /^(غيرها|غيره|سائر|موضع|مواضع|اخري|الاخري)/.test(bare(next[0]))) target = null;
    } else if (w === "وفيها" || w === "فيها") target = named ?? surah;
  }
  return out;
}

const findCache = new Map<string, [number, number, number, number][]>();

/**
 * The places a quote may be, in the surahs given (all if none): the whole quote first; failing
 * that, its first six words or fewer, down to two (a quote may run past its ayah, or be cut with
 * «الآية»). Strict spellings first; then, for a quote of two words or more, the loosest
 * (pipeline/gharib.ts matchHeadword: «الحياة» / «ٱلْحَيَوٰةُ», a quote without its و).
 */
export function findQuote(quote: string, quran: QuranWords, surahs?: number[]): [number, number, number, number][] {
  const cacheKey = `${quote}|${surahs?.join(",") ?? ""}`;
  const cached = findCache.get(cacheKey);
  if (cached) return cached;
  const words = quote.replace(/[^\u0621-\u0652\u0670\u0671 ]/g, " ").split(/\s+/).filter(Boolean);
  const list = surahs ?? quran.counts.map((_, i) => i + 1);
  const sizes = [words.length, ...[6, 5, 4, 3, 2].filter((n) => n < words.length)];
  const found: [number, number, number, number][] = [];
  for (const strict of words.length > 1 ? [true, false] : [true]) {
    for (const n of sizes) {
      const head = words.slice(0, n).join(" ");
      for (const s of list) {
        for (let a = 1; a <= (quran.counts[s - 1] ?? 0); a++) {
          const at = matchHeadword(head, quran.of(s, a) ?? [], 0, strict);
          if (at) found.push([s, a, at[0], at[1]]);
        }
      }
      if (found.length) break;
    }
    if (found.length) break;
  }
  findCache.set(cacheKey, found);
  return found;
}

/** An item of the book, placed: the ayah it is on (null: on the whole surah) and its quotes. */
export interface KarmaniItem extends RawItem {
  ayah: number | null;
  quotes: Quote[];
}

/** Ayahs the book's items are on, set by hand where its quotes don't say: seq → ayah. */
export type PlacesByHand = Record<number, number | null>;

/**
 * Places every item and its quotes. The item is on the first quote found in its own surah, nearest
 * after the item before (the book follows the surah's order). Each other quote is looked for in the
 * surah the text names, then anywhere; of several places, the one that shares wording with the
 * item's ayah (`related`) is taken, else the one in the item's surah nearest to it, else a single
 * place. A quote that is still ambiguous is left unplaced.
 */
export function placeKarmani(
  raw: RawItem[],
  quran: QuranWords,
  names: string[],
  related: (a: [number, number], b: [number, number]) => boolean,
  byHand: PlacesByHand = {},
): { items: KarmaniItem[]; unplaced: number[] } {
  const items: KarmaniItem[] = [];
  const unplaced: number[] = [];
  let cursor: [number, number] = [0, 0];
  for (const r of raw) {
    if (r.surah !== cursor[0]) cursor = [r.surah, 1];
    const found = quoteSurahs(r.text, r.surah, names).map((q) => ({ ...q, places: q.text ? findQuote(q.text, quran, q.surah ? [q.surah] : undefined) : [] }));
    // The item's own ayah.
    let ayah: number | null | undefined = byHand[r.seq];
    if (ayah === undefined) {
      // The first quote found in the item's surah; of its places, the nearest after the cursor.
      const own = found.map((q) => q.places.filter((p) => p[0] === r.surah).map((p) => p[1])).find((list) => list.length) ?? [];
      ayah = own.length ? own.reduce((best, a) => (cost(a, cursor[1]) < cost(best, cursor[1]) ? a : best)) : null;
    }
    if (ayah === null && byHand[r.seq] === undefined) unplaced.push(r.seq);
    if (ayah) cursor = [r.surah, ayah];
    const home: [number, number] | null = ayah ? [r.surah, ayah] : null;
    const quotes: Quote[] = found.map((q) => {
      let places = q.places;
      if (!places.length && q.surah && q.text) places = findQuote(q.text, quran);
      return { text: q.text, at: q.at, place: choose(places, home, related) };
    });
    items.push({ ...r, ayah, quotes });
  }
  return { items, unplaced };
}

// Ahead of the cursor is cheap, behind it dearer.
const cost = (a: number, at: number) => (a >= at ? a - at : (at - a) * 3);

function choose(
  places: [number, number, number, number][],
  home: [number, number] | null,
  related: (a: [number, number], b: [number, number]) => boolean,
): [number, number, number, number] | null {
  if (places.length <= 1) return places[0] ?? null;
  if (home) {
    const same = places.find((p) => p[0] === home[0] && p[1] === home[1]);
    if (same) return same;
    const rel = places.filter((p) => related(home, [p[0], p[1]]));
    if (rel.length) return rel[0];
    const inSurah = places.filter((p) => p[0] === home[0]);
    if (inSurah.length) return inSurah.reduce((b, p) => (Math.abs(p[1] - home[1]) < Math.abs(b[1] - home[1]) ? p : b));
  }
  return null;
}

/** Items whose ayah the script can't find: seq → ayah of the item's surah, or null for the surah as a whole. */
export const KARMANI_PLACES_BY_HAND: PlacesByHand = {
  204: 14, // «فَإِن لم يَسْتَجِيبُوا لكم»: the Uthmani text writes «فَإِلَّمْ» as one word (11:14)
  497: null, // القمر: on the four stories as a whole
  571: null, // البينة: «وقد سبق»
  586: null, // النصر: on the surah as a whole
};

/**
 * The committed file (pipeline/sources/karmani.json): the book's items with their ayah (null: the
 * surah as a whole) and the places of their quotes, by where each {…} is in the text.
 */
export interface KarmaniFile {
  source: { title: string; author: string; edition: string; url: string; fetchedAt: string };
  items: [
    seq: number, surah: number, ayah: number | null, page: number, printed: number, text: string,
    quotes: [start: number, end: number, surah: number, ayah: number, from: number, to: number][],
  ][];
}

/** Every ayah of the Quran with its words, in order (for findSimilar). */
export function allAyahs(quran: QuranWords): AyahWords[] {
  const out: AyahWords[] = [];
  quran.counts.forEach((count, i) => {
    for (let a = 1; a <= count; a++) out.push({ surah: i + 1, ayah: a, words: quran.of(i + 1, a) ?? [] });
  });
  return out;
}

/** Whether two ayahs share wording (a pair or a group of `similar`): a test on surah:ayah. */
export function relatedAyahs(ayahs: AyahWords[], similar: Similar): (a: [number, number], b: [number, number]) => boolean {
  const index = new Map(ayahs.map((x, i) => [`${x.surah}:${x.ayah}`, i]));
  const n = ayahs.length;
  const set = new Set<number>();
  const add = (x: number, y: number) => set.add(Math.min(x, y) * n + Math.max(x, y));
  for (const p of similar.pairs) add(p.x, p.y);
  for (const g of similar.groups) for (const a of g.places) for (const b of g.places) if (a[0] !== b[0]) add(a[0], b[0]);
  return (a, b) => {
    const x = index.get(`${a[0]}:${a[1]}`);
    const y = index.get(`${b[0]}:${b[1]}`);
    return x !== undefined && y !== undefined && set.has(Math.min(x, y) * n + Math.max(x, y));
  };
}
