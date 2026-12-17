// The 15-line layout of the Madinah mushaf (King Fahd Complex, 1421H print: 604 pages, 15 lines
// each). For every ayah it records the page, the line of each of its words and the line of its
// end-of-ayah sign, aligned to the words of the Tanzil Uthmani text this app displays.
//
// Source: the Quran.com API (the same layout as QUL's "KFGQPC V2 layout (1421H print)"), which gives
// `v2_page` / `line_v2` per word. Only these numbers are kept, never the API's text.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LAYOUT_FILE, RAW_DIR, isWordToken, splitBasmala } from "./common.ts";

export const LAYOUT_API = "https://api.quran.com/api/v4";
export const PAGES = 604;
export const LINES_PER_PAGE = 15;

/** Per ayah: its page, the line of each Tanzil word (basmala of verse 1 excluded), the line of its end sign. */
export interface AyahLayout {
  p: number;
  w: number[];
  e: number;
}
export interface LayoutFile {
  edition: string;
  source: string;
  fetchedAt: string;
  ayahs: Record<string, AyahLayout>; // "surah:ayah"
}

/** A word as the API returns it (only the fields we ask for). */
export interface ApiWord {
  char_type_name: string; // "word" | "end"
  text_uthmani: string;
  v2_page: number;
  line_v2: number;
}
interface ApiPage {
  verses: { verse_key: string; words: ApiWord[] }[];
  pagination?: { next_page: number | null };
}

// Consonant skeleton: the two texts spell some long vowels and hamza seats differently
// (ٱفْتَرَىٰهُ / افْتَرَاهُ), so those letters are dropped along with all marks and spaces.
export const skeleton = (t: string) =>
  t
    .replace(/[اأإآٱءؤئىيو]/g, "")
    .replace(/ة/g, "ه")
    .replace(/[^ء-ي]/g, "");

/**
 * Assigns each Tanzil word of an ayah the line of the API word it belongs to. The two texts split
 * words the same way except in a few places where the API joins two words (e.g. «بَعْدَ مَا»);
 * there the letters decide which API word covers which Tanzil words.
 */
export function alignAyah(key: string, tanzilWords: string[], apiWords: ApiWord[]): AyahLayout {
  const words = apiWords.filter((w) => w.char_type_name === "word");
  const end = apiWords.find((w) => w.char_type_name === "end");
  if (!end) throw new Error(`${key}: no end-of-ayah sign in the layout`);
  const pages = new Set([...words, end].map((w) => w.v2_page));
  if (pages.size !== 1) throw new Error(`${key}: ayah spans pages ${[...pages].join(", ")}`);
  const covers = alignWords(key, words.map((w) => w.text_uthmani), tanzilWords);
  return { p: end.v2_page, w: covers.flatMap((c, i) => c.map(() => words[i].line_v2)), e: end.line_v2 };
}

/**
 * For each API word of an ayah, the indexes of the Tanzil words it covers: one each, except where
 * the API joins two words (e.g. «بَعْدَ مَا»); there the letters decide.
 */
export function alignWords(key: string, apiWords: string[], tanzilWords: string[]): number[][] {
  if (apiWords.length === tanzilWords.length) return apiWords.map((_, i) => [i]);
  const out: number[][] = [];
  let i = 0;
  for (const w of apiWords) {
    const target = skeleton(w);
    const covered: number[] = [];
    let got = "";
    do {
      if (i >= tanzilWords.length) throw new Error(`${key}: the API has more words than the text`);
      covered.push(i);
      got += skeleton(tanzilWords[i++]);
    } while (got.length < target.length);
    if (got !== target) throw new Error(`${key}: cannot align «${w}» to the text`);
    out.push(covered);
  }
  if (i !== tanzilWords.length) throw new Error(`${key}: the API has fewer words than the text`);
  return out;
}

/** Tanzil words of an ayah as the app counts them (pause marks excluded, opening basmala removed). */
export function tanzilWords(text: string, surah: number, ayah: number): string[] {
  const [, verse] = splitBasmala(text, surah, ayah);
  return verse.split(" ").filter((t) => t && isWordToken(t));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchPage(page: number, attempt = 1): Promise<ApiPage> {
  // by_page groups by the 1405H pages; words carry their 1421H page, which can differ by an ayah.
  const url =
    `${LAYOUT_API}/verses/by_page/${page}?words=true&per_page=50&fields=verse_key` +
    `&word_fields=text_uthmani,v2_page,line_v2`;
  const res = await fetch(url, { headers: { "User-Agent": "quran-sciences-app/0.1", Accept: "application/json" } });
  if (res.ok) return (await res.json()) as ApiPage;
  if (attempt < 5 && (res.status === 429 || res.status >= 500)) {
    await sleep(1500 * attempt);
    return fetchPage(page, attempt + 1);
  }
  throw new Error(`HTTP ${res.status} for ${url}`);
}

/** Downloads the layout of all 604 pages and aligns it to the Tanzil text in data/raw/. */
export async function downloadLayout(): Promise<LayoutFile> {
  const text = new Map<string, string>();
  for (const line of readFileSync(join(RAW_DIR, "quran-uthmani.txt"), "utf8").split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const [s, a, ...rest] = line.split("|");
    text.set(`${Number(s)}:${Number(a)}`, rest.join("|").trim());
  }

  const apiWords = new Map<string, ApiWord[]>();
  let next = 1;
  const worker = async () => {
    while (next <= PAGES) {
      const page = next++;
      const data = await fetchPage(page);
      if (data.pagination?.next_page) throw new Error(`page ${page}: more than 50 verses`);
      for (const v of data.verses) apiWords.set(v.verse_key, v.words);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));

  const ayahs: Record<string, AyahLayout> = {};
  for (const [key, t] of text) {
    const words = apiWords.get(key);
    if (!words) throw new Error(`${key}: missing from the layout`);
    const [s, a] = key.split(":").map(Number);
    ayahs[key] = alignAyah(key, tanzilWords(t, s, a), words);
  }
  return {
    edition: "Madinah mushaf, King Fahd Complex, 1421H print (15 lines, 604 pages)",
    source: `${LAYOUT_API} (v2_page, line_v2)`,
    fetchedAt: new Date().toISOString(),
    ayahs,
  };
}

export const loadLayout = (): LayoutFile => JSON.parse(readFileSync(LAYOUT_FILE, "utf8"));
export const saveLayout = (l: LayoutFile) => writeFileSync(LAYOUT_FILE, JSON.stringify(l));
