// Client-side Quran search over the simple (undiacritized) text. Pure functions, no React.

export interface SearchIndex {
  names: string[]; // surah names, index = surah - 1
  counts: number[]; // ayah counts
  starts: number[]; // mushaf page each surah starts on
  texts: string[]; // simple text of every ayah in mushaf order
  /** Mushaf page of every ayah, same order as texts (missing from indexes cached by older versions). */
  pages?: number[];
}

/** Position of an ayah in the index's per-ayah arrays (texts, pages). */
export function ayahIndex(index: Pick<SearchIndex, "counts">, surah: number, ayah: number) {
  let i = ayah - 1;
  for (let s = 0; s < surah - 1; s++) i += index.counts[s];
  return i;
}

// One-to-one letter folding, so positions in folded text match positions in the original.
const FOLD: Record<string, string> = {
  "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ى": "ي", "ة": "ه", "ؤ": "و", "ئ": "ي",
};
export const fold = (s: string) => s.replace(/[أإآٱىةؤئ]/g, (c) => FOLD[c]);

const toAsciiDigits = (s: string) =>
  s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

const latin = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * A surah filter as typed (the sidebar, the home page): a number matches surahs whose number starts
 * with it; a name ignores letter variants, «سورة» and «ال»; Latin letters match the transliteration.
 */
export function surahMatcher(input: string): (id: number, name: string, translit?: string) => boolean {
  const q = normalizeQuery(input).replace(/^سور[هت] /, "");
  if (!q) return () => true;
  if (/^\d+$/.test(q)) return (id) => String(id).startsWith(q);
  const qName = q.replace(/^ال/, "");
  const qLatin = latin(q);
  return (_, name, translit) =>
    fold(name).replace(/^ال/, "").includes(qName) || (!!qLatin && !!translit && latin(translit).includes(qLatin));
}

/** Normalizes user input: digits, diacritics, tatweel, letter variants, spacing. */
export function normalizeQuery(q: string) {
  return fold(
    toAsciiDigits(q)
      .replace(/[ً-ٰٟۖ-ۭـ]/g, "")
      .replace(/[^\p{L}\p{N}:\s]/gu, " ")
      .replace(/\s+/g, " ")
      .trim(),
  )
    // The simple text writes the vocative as two words: «يا أيها», «يا أيتها». Accept يأيها,
    // ياأيها, يا أيها…
    .replace(/(^| )يا? ?ا?(يها|يتها)(?= |$)/g, "$1يا ا$2");
}

const stripAl = (s: string) => s.replace(/^ال/, "");
const SURAH_WORD = /^(سوره|سورت)\s+/;

export type Jump =
  | { kind: "ayah"; surah: number; ayah: number }
  | { kind: "surah"; surah: number }
  | { kind: "page"; page: number };

/** Recognizes direct references: "2:255", "2 255", "البقرة 255", "سورة الكهف", "صفحة 50". */
export function findJumps(index: SearchIndex, query: string): Jump[] {
  const q = normalizeQuery(query);
  if (!q) return [];
  const valid = (s: number, a?: number) =>
    s >= 1 && s <= 114 && (a === undefined || (a >= 1 && a <= index.counts[s - 1]));

  let m = /^(\d{1,3})\s*[:\s]\s*(\d{1,3})$/.exec(q);
  if (m && valid(+m[1], +m[2])) return [{ kind: "ayah", surah: +m[1], ayah: +m[2] }];

  m = /^(?:ص|صفحه|الصفحه|page|p)\s*(\d{1,3})$/i.exec(q);
  if (m && +m[1] >= 1 && +m[1] <= 604) return [{ kind: "page", page: +m[1] }];

  m = /^(\d{1,3})$/.exec(q);
  if (m && valid(+m[1])) return [{ kind: "surah", surah: +m[1] }];

  // Surah name, optionally followed by an ayah number.
  m = /^(.+?)\s*(\d{1,3})?$/.exec(q.replace(SURAH_WORD, ""));
  if (!m) return [];
  const name = stripAl(m[1].trim());
  if (name.length < 2) return [];
  const ayah = m[2] ? +m[2] : undefined;
  const jumps: Jump[] = [];
  index.names.forEach((n, i) => {
    const folded = stripAl(normalizeQuery(n));
    const exact = folded === name;
    if (exact || (!ayah && folded.startsWith(name))) {
      const surah = i + 1;
      if (ayah !== undefined && valid(surah, ayah)) jumps.unshift({ kind: "ayah", surah, ayah });
      else if (ayah === undefined) jumps[exact ? "unshift" : "push"]({ kind: "surah", surah });
    }
  });
  return jumps.slice(0, 5);
}

/**
 * Match offsets of `w` in `t`. Words of 3+ letters match anywhere (Arabic attaches و ف ب ل ال…
 * to words); 1–2 letter words (يا، من، لا…) only match whole words, or they'd hit everything.
 */
function occurrences(t: string, w: string): [number, number][] {
  const whole = w.length <= 2;
  const out: [number, number][] = [];
  for (let p = t.indexOf(w); p !== -1; p = t.indexOf(w, p + 1)) {
    const end = p + w.length;
    if (whole && ((p > 0 && t[p - 1] !== " ") || (end < t.length && t[end] !== " "))) continue;
    out.push([p, end]);
  }
  return out;
}

export interface Hit {
  surah: number;
  ayah: number;
  /** Position in the index's per-ayah arrays. */
  at: number;
  text: string;
  ranges: [number, number][]; // match [start, end) offsets in `text`, sorted, non-overlapping
}

/**
 * All ayahs containing every query word (substring match on folded text). Ayahs containing the
 * whole query as a phrase come first; each group is in mushaf order.
 */
export function searchAyahs(index: SearchIndex, query: string, folded: string[]): Hit[] {
  const normalized = normalizeQuery(query);
  const words = normalized
    .split(" ")
    .filter((w) => w && !/^\d+$/.test(w) && w !== ":");
  if (!words.length || words.every((w) => w.length < 2)) return [];

  const phrase = words.join(" ");
  const phraseHits: Hit[] = [];
  const hits: Hit[] = [];
  let surah = 1;
  let ayah = 0;
  for (let i = 0; i < folded.length; i++) {
    ayah++;
    if (ayah > index.counts[surah - 1]) {
      surah++;
      ayah = 1;
    }
    const t = folded[i];
    if (!words.every((w) => t.includes(w))) continue; // cheap pre-filter
    const found = words.map((w) => occurrences(t, w));
    if (found.some((f) => f.length === 0)) continue;
    const ranges: [number, number][] = found.flat();
    ranges.sort((a, b) => a[0] - b[0]);
    const merged: [number, number][] = [];
    for (const r of ranges) {
      const last = merged.at(-1);
      if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
      else merged.push([r[0], r[1]]);
    }
    const hit = { surah, ayah, at: i, text: index.texts[i], ranges: merged };
    (words.length > 1 && t.includes(phrase) ? phraseHits : hits).push(hit);
  }
  return phraseHits.concat(hits);
}
