// Tajweed rules of every ayah (riwayat Hafs 'an 'Asim), as word positions in the Tanzil text this
// app displays.
//
// Source: the Quran.com API's tajweed text (`/quran/verses/uthmani_tajweed`), where each rule is a
// span: «سِنَ<tajweed class=idgham_ghunnah>ةٌ و</tajweed>َلَا». Only the rule and the words it falls
// on are kept, never the API's text. A span across two words (an idgham, an ikhfa from a tanween
// into the next word) keeps both.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RAW_DIR, TAJWEED_RULES } from "./common.ts";
import { LAYOUT_API, alignWords, skeleton, tanzilWords } from "./layout.ts";

export const TAJWEED_FILE = join(RAW_DIR, "tajweed.json");

/** [rule key, first word, last word] (Tanzil word indexes, as waqf_marks.word_index). */
export type TajweedMark = [string, number, number];

/** A rule span in the API's words: first and last word, and the span's first and last character in them. */
export interface ApiSpan {
  rule: string;
  from: number;
  fromChar: number;
  to: number;
  toChar: number;
}

export interface TajweedFile {
  edition: string;
  source: string;
  fetchedAt: string;
  ayahs: Record<string, TajweedMark[]>; // "surah:ayah"
}

const RULES = new Set<string>(TAJWEED_RULES.map((r) => r.key));
const LETTER = /[\u0621-\u064A\u066E-\u06D3\u06D5\u06FA-\u06FF]/;

/**
 * Parses one verse of the API's tajweed text into its words and rule spans (API word indexes).
 * Tokens with no letter (a pause mark standing alone, the end-of-ayah number) are not words.
 * The upstream text has a damaged opening tag in one place («ٱفْتَرَ>ٮٰ</tajweed>هُ», 32:3): a closing
 * tag with nothing open is skipped (that rule is lost there) and reported in `warnings`.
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
      if (!RULES.has(tag[1])) throw new Error(`${key}: unknown tajweed rule "${tag[1]}"`);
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
    out.push({ rule: s.rule, from, fromChar: first - starts[from], to, toChar: last - starts[to] });
  }
  return { words, spans: out };
}

/**
 * The Tanzil word a character of an API word belongs to, where the API joins several Tanzil words
 * into one («بَعْدَمَا»): counted by consonant skeleton, which both texts share.
 */
function tanzilWordAt(apiWord: string, char: number, covered: number[], tanzil: string[]) {
  if (covered.length === 1) return covered[0];
  let letters = skeleton(apiWord.slice(0, char + 1)).length; // skeleton letters up to this character
  for (const i of covered) {
    letters -= skeleton(tanzil[i]).length;
    if (letters <= 0) return i;
  }
  return covered.at(-1)!;
}

/** Maps a verse's spans from API words to Tanzil words; drops repeats (a rule twice in one word). */
export function alignTajweed(key: string, api: { words: string[]; spans: ApiSpan[] }, tanzil: string[]): TajweedMark[] {
  const covers = alignWords(key, api.words, tanzil);
  const seen = new Set<string>();
  const out: TajweedMark[] = [];
  for (const s of api.spans) {
    const from = tanzilWordAt(api.words[s.from], s.fromChar, covers[s.from], tanzil);
    const to = Math.max(from, tanzilWordAt(api.words[s.to], s.toChar, covers[s.to], tanzil));
    const m: TajweedMark = [s.rule, from, to];
    const id = m.join();
    if (!seen.has(id)) {
      seen.add(id);
      out.push(m);
    }
  }
  return out.sort((x, y) => x[1] - y[1] || x[2] - y[2]);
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
  for (const line of readFileSync(join(RAW_DIR, "quran-uthmani.txt"), "utf8").split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const [s, a, ...rest] = line.split("|");
    const key = `${Number(s)}:${Number(a)}`;
    const html = verses.get(key);
    if (html === undefined) throw new Error(`${key}: missing from the tajweed text`);
    ayahs[key] = alignTajweed(key, parseTajweedVerse(key, html, warnings), tanzilWords(rest.join("|").trim(), Number(s), Number(a)));
  }
  if (Object.keys(ayahs).length !== 6236) throw new Error(`expected 6236 ayahs, got ${Object.keys(ayahs).length}`);
  for (const w of warnings) console.warn(`warning: tajweed ${w}`);
  if (warnings.length > 10) throw new Error(`the tajweed text has ${warnings.length} damaged places; check the API`);
  return {
    edition: "Tajweed rules, riwayat Hafs 'an 'Asim",
    source: `${LAYOUT_API}/quran/verses/uthmani_tajweed (rule spans only)`,
    fetchedAt: new Date().toISOString(),
    ayahs,
  };
}

export const loadTajweed = (): TajweedFile => JSON.parse(readFileSync(TAJWEED_FILE, "utf8"));
export const saveTajweed = (t: TajweedFile) => writeFileSync(TAJWEED_FILE, JSON.stringify(t));
