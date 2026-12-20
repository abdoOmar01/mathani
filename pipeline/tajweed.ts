// Tajweed rules of every ayah (riwayat Hafs 'an 'Asim), as word positions in the Tanzil text this
// app displays.
//
// Source: the Quran.com API's tajweed text (`/quran/verses/uthmani_tajweed`), where each rule is a
// span: «سِنَ<tajweed class=idgham_ghunnah>ةٌ و</tajweed>َلَا». Only the rule and where it falls are
// kept, never the API's text: the words, and the characters of the Tanzil words (so the reader can
// colour the letters, as a printed tajweed mushaf does). A span across two words (an idgham, an
// ikhfa from a tanween into the next word) keeps both.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RAW_DIR, TAJWEED_RULES } from "./common.ts";
import { LAYOUT_API, alignWords, tanzilWords } from "./layout.ts";

export const TAJWEED_FILE = join(RAW_DIR, "tajweed.json");

/**
 * [rule key, first word, last word, first character, last character]: Tanzil word indexes (as
 * waqf_marks.word_index), and the span's first character in its first word and last character in
 * its last word (UTF-16 indexes into the Tanzil word, inclusive).
 */
export type TajweedMark = [string, number, number, number, number];

/** A rule span in the API's words: first and last word, and the span's first and last character in them. */
export interface ApiSpan {
  rule: string;
  from: number;
  fromChar: number;
  to: number;
  toChar: number;
}

/** Bumped when the stored marks change (their meaning, or a repair); an older tajweed.json is downloaded again. */
export const TAJWEED_FORMAT = 4;

export interface TajweedFile {
  format?: number; // TAJWEED_FORMAT; missing in the first files
  edition: string;
  source: string;
  fetchedAt: string;
  ayahs: Record<string, TajweedMark[]>; // "surah:ayah"
}

const RULES = new Set<string>(TAJWEED_RULES.map((r) => r.key));
// The API's class for both obligatory-length madds; split into madda_muttasil / madda_munfasil.
const OBLIGATORY = "madda_obligatory";
const HAMZA = /[\u0621\u0623-\u0626\u0654\u0655]/; // ء أ ؤ إ ئ, and hamza marks over/under a letter or tatweel
const LETTER = /[\u0621-\u064A\u066E-\u06D3\u06D5\u06FA-\u06FF]/;

/**
 * Known damage in the API's tajweed text, repaired before parsing: verse key → [damaged, repaired].
 * 32:3 «ٱفْتَرَ>ٮٰ</tajweed>هُ» lost its opening tag's `<tajweed class=madda_normal`; the same words
 * in 10:38 and 11:13 carry that rule on the same letters. When upstream fixes a place, the damaged
 * text is no longer there and `repairTajweed` says so, so the entry can be removed.
 */
export const TAJWEED_REPAIRS: Record<string, [string, string]> = {
  "32:3": ["فْتَرَ>ٮٰ</tajweed>", "فْتَرَ<tajweed class=madda_normal>ٮٰ</tajweed>"],
};

/** Applies TAJWEED_REPAIRS to one verse; `fixed` collects keys whose damage is gone upstream. */
export function repairTajweed(key: string, html: string, fixed: string[] = []): string {
  const repair = TAJWEED_REPAIRS[key];
  if (!repair) return html;
  if (!html.includes(repair[0])) {
    fixed.push(key);
    return html;
  }
  return html.replace(repair[0], repair[1]);
}

/**
 * Parses one verse of the API's tajweed text into its words and rule spans (API word indexes).
 * Tokens with no letter (a pause mark standing alone, the end-of-ayah number) are not words.
 * A closing tag with nothing open (a damaged opening tag, like 32:3's before TAJWEED_REPAIRS) is
 * skipped (that rule is lost there) and reported in `warnings`.
 */
export function parseTajweedVerse(
  key: string,
  html: string,
  warnings: string[] = [],
): { words: string[]; spans: ApiSpan[] } {
  const body = html.replace(/<span class=end>[^<]*<\/span>/g, "");
  // Strip the tags, remembering each span as character offsets into the plain text.
  let plain = "";
  const open: { rule: string; start: number }[] = [];
  const spans: { rule: string; start: number; end: number }[] = [];
  for (const part of body.split(/(<[^>]+>)/)) {
    const tag = /^<tajweed class=([a-z_]+)>$/.exec(part);
    if (tag) {
      if (!RULES.has(tag[1]) && tag[1] !== OBLIGATORY) throw new Error(`${key}: unknown tajweed rule "${tag[1]}"`);
      open.push({ rule: tag[1], start: plain.length });
    } else if (part === "</tajweed>") {
      const o = open.pop();
      if (o) spans.push({ ...o, end: plain.length });
      else warnings.push(`${key}: a closing tajweed tag with no opening tag (skipped)`);
    } else if (part.startsWith("<")) {
      throw new Error(`${key}: unexpected markup ${part}`);
    } else {
      plain += part.replace(/[<>]/g, ""); // the remains of a damaged tag
    }
  }
  if (open.length) throw new Error(`${key}: unbalanced tajweed tags`);

  // The word each character belongs to (-1: a space or a token that is not a word).
  const wordAt = new Int32Array(plain.length).fill(-1);
  const words: string[] = [];
  const starts: number[] = [];
  for (const m of plain.matchAll(/\S+/g)) {
    if (!LETTER.test(m[0])) continue;
    wordAt.fill(words.length, m.index, m.index + m[0].length);
    words.push(m[0]);
    starts.push(m.index);
  }

  // Muttasil when a hamza follows in the same word («ٱلسُّفَهَآءُ»), else munfasil («كَمَآ ءَامَنَ»).
  const hamzaInWordAfter = (i: number) => {
    for (; i < plain.length && !/\s/.test(plain[i]); i++) if (HAMZA.test(plain[i])) return true;
    return false;
  };

  const out: ApiSpan[] = [];
  for (const s of spans) {
    let first = -1;
    let last = -1;
    for (let c = s.start; c < s.end; c++) {
      if (wordAt[c] < 0) continue;
      if (first < 0) first = c;
      last = c;
    }
    if (first < 0) continue; // only spaces or a pause mark
    const from = wordAt[first];
    const to = wordAt[last];
    const rule = s.rule === OBLIGATORY ? (hamzaInWordAfter(s.end) ? "madda_muttasil" : "madda_munfasil") : s.rule;
    out.push({ rule, from, fromChar: first - starts[from], to, toChar: last - starts[to] });
  }
  return { words, spans: out };
}

// Characters the two texts write differently in the same place: the API's form → Tanzil's.
const SAME_PLACE: Record<string, string> = {
  "\u0672": "\u0670", // ٲ → dagger alef «ذَٰلِكَ»
  "\u0652": "\u06DF", // sukun → the round sukun of a silent letter «كَفَرُوا۟»
  "\u06E0": "\u06DF",
  "\u066E": "\u0649", // dotless beh → alef maqsura «ٱلتَّوْرَىٰةَ»
  "\u064F": "\u064C", // iqlab: haraka → tanween «أَلِيمٌۢ»
  "\u0650": "\u064D",
  "\u064E": "\u064B",
};
const same = (api: string, tanzil: string) => api === tanzil || SAME_PLACE[api] === tanzil;

/**
 * Where each character of an API word is in the Tanzil text: an alignment (longest common
 * subsequence) of the API word with the Tanzil words it covers, laid end to end. Characters only
 * one text has (pause marks, tatweel, a hamza written on another seat) map to -1.
 */
export function alignChars(api: string, tanzil: string): number[] {
  const n = api.length;
  const m = tanzil.length;
  const lcs = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = same(api[i], tanzil[j]) ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const out = new Array<number>(n).fill(-1);
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (same(api[i], tanzil[j])) out[i++] = j++;
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) i++;
    else j++;
  }
  return out;
}

/** Maps a verse's spans from API words to Tanzil words and characters; drops repeats. */
export function alignTajweed(key: string, api: { words: string[]; spans: ApiSpan[] }, tanzil: string[]): TajweedMark[] {
  const covers = alignWords(key, api.words, tanzil);
  // Per API word: each character's [Tanzil word, character], or undefined where only the API has it.
  const places = api.words.map((w, i) => {
    const words = covers[i];
    const at: [number, number][] = [];
    for (const t of words) for (let c = 0; c < tanzil[t].length; c++) at.push([t, c]);
    return alignChars(w, words.map((t) => tanzil[t]).join("")).map((j) => (j < 0 ? undefined : at[j]));
  });
  // A span's first character in the Tanzil text: its first character Tanzil also has; the same,
  // searching back, for its last. A span of characters only the API has keeps its neighbour.
  const find = (word: number, from: number, step: 1 | -1, stop: number): [number, number] => {
    const p = places[word];
    for (let c = from; step > 0 ? c <= stop : c >= stop; c += step) if (p[c]) return p[c]!;
    for (let c = from; c >= 0 && c < p.length; c -= step) if (p[c]) return p[c]!;
    return [covers[word][0], 0];
  };

  const seen = new Set<string>();
  const out: TajweedMark[] = [];
  for (const s of api.spans) {
    const sameWord = s.from === s.to;
    const [from, fromChar] = find(s.from, s.fromChar, 1, sameWord ? s.toChar : api.words[s.from].length - 1);
    let [to, toChar] = find(s.to, s.toChar, -1, sameWord ? s.fromChar : 0);
    if (to < from || (to === from && toChar < fromChar)) [to, toChar] = [from, fromChar];
    const m: TajweedMark = [s.rule, from, to, fromChar, toChar];
    const id = m.join();
    if (!seen.has(id)) {
      seen.add(id);
      out.push(m);
    }
  }
  return out.sort((x, y) => x[1] - y[1] || x[3] - y[3] || x[2] - y[2] || x[4] - y[4]);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchAll(attempt = 1): Promise<{ verse_key: string; text_uthmani_tajweed: string }[]> {
  const url = `${LAYOUT_API}/quran/verses/uthmani_tajweed`;
  const res = await fetch(url, { headers: { "User-Agent": "quran-sciences-app/0.1", Accept: "application/json" } });
  if (res.ok) return ((await res.json()) as { verses: { verse_key: string; text_uthmani_tajweed: string }[] }).verses;
  if (attempt < 5 && (res.status === 429 || res.status >= 500)) {
    await sleep(1500 * attempt);
    return fetchAll(attempt + 1);
  }
  throw new Error(`HTTP ${res.status} for ${url}`);
}

/** Downloads the tajweed text of all 6236 ayahs and aligns it to the Tanzil text in data/raw/. */
export async function downloadTajweed(): Promise<TajweedFile> {
  const verses = new Map((await fetchAll()).map((v) => [v.verse_key, v.text_uthmani_tajweed]));
  const ayahs: Record<string, TajweedMark[]> = {};
  const warnings: string[] = [];
  const fixed: string[] = [];
  for (const line of readFileSync(join(RAW_DIR, "quran-uthmani.txt"), "utf8").split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const [s, a, ...rest] = line.split("|");
    const key = `${Number(s)}:${Number(a)}`;
    const raw = verses.get(key);
    if (raw === undefined) throw new Error(`${key}: missing from the tajweed text`);
    const html = repairTajweed(key, raw, fixed);
    ayahs[key] = alignTajweed(key, parseTajweedVerse(key, html, warnings), tanzilWords(rest.join("|").trim(), Number(s), Number(a)));
  }
  if (Object.keys(ayahs).length !== 6236) throw new Error(`expected 6236 ayahs, got ${Object.keys(ayahs).length}`);
  for (const w of warnings) console.warn(`warning: tajweed ${w}`);
  if (fixed.length) console.log(`note: the tajweed text of ${fixed.join(" ")} is no longer damaged: remove it from TAJWEED_REPAIRS`);
  if (warnings.length > 10) throw new Error(`the tajweed text has ${warnings.length} damaged places; check the API`);
  return {
    format: TAJWEED_FORMAT,
    edition: "Tajweed rules, riwayat Hafs 'an 'Asim",
    source: `${LAYOUT_API}/quran/verses/uthmani_tajweed (rule spans only)`,
    fetchedAt: new Date().toISOString(),
    ayahs,
  };
}

/** True when tajweed.json is missing or was written in an older format. */
export function tajweedOutdated(): boolean {
  try {
    return (JSON.parse(readFileSync(TAJWEED_FILE, "utf8")) as TajweedFile).format !== TAJWEED_FORMAT;
  } catch {
    return true;
  }
}

export function loadTajweed(): TajweedFile {
  const t = JSON.parse(readFileSync(TAJWEED_FILE, "utf8")) as TajweedFile;
  if (t.format !== TAJWEED_FORMAT) throw new Error(`${TAJWEED_FILE} is in an older format: run npm run data:download`);
  return t;
}
export const saveTajweed = (t: TajweedFile) => writeFileSync(TAJWEED_FILE, JSON.stringify(t));
