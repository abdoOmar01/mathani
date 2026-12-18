// The data the ayah page (/ayah/?s=2&a=255) loads instead of being prerendered 6236 times:
// - /data/meta.json: surahs, tafsir books, waqf types, tajweed rules (one small file);
// - /data/surah/<n>.json: every ayah of a surah with its waqf and tajweed places and its غريب words,
//   and where each tafsir's passages for the surah are (which chunk file covers which ayahs);
// - /data/tafsir/<book>/<n>-<chunk>.json: a tafsir's passages for part of a surah, each once
//   (a passage explaining ayahs 1–5 is no longer repeated on five pages);
// - /data/nuzul/<n>.json: the surah's أسباب النزول and الناسخ والمنسوخ entries, only for surahs that
//   have any (an ayah's `nuzul` counts say whether to load it);
// - /data/riwaya/<riwaya>/<n>.json: the surah in another riwaya, Hafs ayah by Hafs ayah (RiwayaData).
// - /data/qiraat/<n>.json: the surah's qira'at («البدور الزاهرة»): its items word by word, and the
//   lists and remarks the book gives at the end of each quarter that touches the surah.
// Written at build time by route handlers (src/app/data/**) from data/quran.db; this module holds
// their shapes, the pure helpers both sides share, and the loaders the browser uses.
import { withBase } from "./base-path.ts";

export interface MetaSurah {
  name: string; // Arabic
  translit: string;
  en: string;
  meccan: boolean;
  order: number; // revelation order
  ayahs: number;
  page: number; // mushaf page it starts on
}

export interface DataMeta {
  surahs: MetaSurah[]; // index = surah - 1
  tafsirs: { id: string; title: string; author: string }[]; // in tab order
  waqfTypes: { key: string; code: string; symbol: string; name: string; rule: string }[];
  tajweedRules: { key: string; name: string; description: string; minor: 0 | 1 }[];
  /** The books of /data/nuzul/ files, for their credit lines. */
  nuzulBooks: { asbab: NuzulBook; naskh: NuzulBook };
  /** The qira'at book (/data/qiraat/), and the ten readers with their rawis, in order. */
  qiraat: { book: NuzulBook; readers: QiraatReader[] };
  /** The riwayat other than Hafs whose text the reader can show (/data/riwaya/). */
  riwayat: Riwaya[];
}

/** A riwaya of /data/riwaya/<key>/ (pipeline/riwayat.ts). */
export interface Riwaya {
  key: string;
  rawi: string; // its rawi in qiraat.readers
  name: string; // «ورش عن نافع»
  short: string; // «ورش»
  ayahs: number; // in its own count
}

/**
 * One Hafs ayah as a riwaya writes it: its words (with their waqf signs), where an ayah of the
 * riwaya's own count ends among them ([word, ayah number]), and the words read differently from Hafs
 * ([word, the Hafs words in its place]).
 */
export type RiwayaAyah = [ayah: number, words: string[], ends: [word: number, ayah: number][], diffs: [word: number, hafs: string][]];
export interface RiwayaData {
  riwaya: string;
  surah: number;
  ayahs: RiwayaAyah[]; // every Hafs ayah of the surah, in order
}

/** A reader (reader === key) or one of his rawis. */
export interface QiraatReader {
  key: string;
  name: string;
  reader: string;
}

export interface NuzulBook {
  title: string;
  author: string;
  url: string; // the book on Shamela; a page is url + "/" + its page id
}

export interface AyahData {
  text: string; // Tanzil Uthmani
  page: number;
  juz: number;
  quarter: number; // hizb quarter, 1–240
  manzil: number;
  sajda: "recommended" | "obligatory" | null;
  waqf: [word: number, type: string][];
  tajweed: [rule: string, from: number, to: number][];
  /** غريب القرآن (السراج): headword, meaning, and its words in the ayah (-1, -1 if not located). */
  gharib: [headword: string, meaning: string, from: number, to: number][];
  /** How many أسباب النزول and الناسخ والمنسوخ entries are on the ayah; absent when none. */
  nuzul?: [asbab: number, naskh: number];
  /** How many qira'at items are on the ayah: farsh (a word read differently), and the others; absent when none. */
  qiraat?: [farsh: number, other: number];
}

/** A chunk of one tafsir's passages in a surah: the ayahs its passages cover, and its file number. */
export type ChunkRef = [from: number, to: number, chunk: number];

export interface SurahData {
  surah: number;
  ayahs: AyahData[]; // index = ayah - 1
  tafsir: Record<string, ChunkRef[]>; // by tafsir id
}

/** A tafsir passage: the ayahs it explains together, and its (sanitized) HTML. */
export type Passage = [from: number, to: number, html: string];

export interface TafsirChunk {
  passages: Passage[];
}

/** A footnote of the book: its printed page, and its text with its number. */
export type BookNote = [page: number, text: string];

/**
 * A sabab (الصحيح المسند): the ayahs it is on, the ayah text it quotes, its paragraphs (ayah quotes
 * in {braces}) and footnotes, and the page it starts on (printed, and Shamela's id for the link).
 */
export type Sabab = [from: number, to: number, quote: string, paragraphs: string[], notes: BookNote[], page: number, sourcePage: number];

/**
 * Ibn al-Jawzi's position on a claim of naskh (pipeline/naskh.ts): `rejects` (محكمة), `affirms`,
 * `partial`, `undecided` (he prefers no view), `reported` (he relays the claim without comment).
 */
export type NaskhVerdict = "rejects" | "affirms" | "partial" | "undecided" | "reported";

/** An ayah claimed abrogated (نواسخ القرآن): as a Sabab, with the ayahs cited as abrogating it ("9:5"). */
export type NaskhClaim = [
  from: number, to: number, paragraphs: string[], notes: BookNote[], page: number, sourcePage: number, abrogating: string[], verdict: NaskhVerdict,
];

export interface NuzulData {
  asbab: Sabab[];
  naskh: NaskhClaim[];
}

/** Where the book names a reader or rawi in a text: [start, end, keys] (QiraatReader.key). */
export type NameSpan = [start: number, end: number, keys: string[]];

/**
 * What a qira'at item is about: `farsh`, a word read differently; `usul`, a reader's general rule at
 * this word (madd, ibdal, imala…); `general`, something true of all the readers.
 */
export type QiraatKind = "farsh" | "usul" | "general";

/**
 * An item of «البدور الزاهرة» on an ayah: the words it is about, the book's headword and text, its
 * kind, the readers it names and where, and its page (printed, and Shamela's id for the link).
 * `repeat`: the item was given at an earlier place too («في الموضعين»).
 */
export type QiraatItem = [
  ayah: number, from: number, to: number, headword: string, text: string, kind: QiraatKind, readers: string[], names: NameSpan[], page: number, sourcePage: number, repeat: 0 | 1,
];

/**
 * A quarter's lists (الممال, المدغم) or remarks (فوائد), on the ayahs of that quarter (from
 * surah:ayah to surah:ayah, which may start in an earlier surah), with the names in each line.
 */
export type QiraatQuarter = [
  fromSurah: number, fromAyah: number, toSurah: number, toAyah: number, title: string, lines: string[], names: NameSpan[][], page: number, sourcePage: number,
];

export interface QiraatData {
  items: QiraatItem[];
  quarters: QiraatQuarter[];
}

/** Everything a full offline copy needs besides the mushaf pages (/data/manifest.json). */
export interface DataManifest {
  core: string[]; // paths under /data/, plus the indexes the app loads
  tafsirs: { id: string; title: string; files: string[]; bytes: number }[];
  /** The text in each other riwaya (/data/riwaya/), downloaded on its own as a tafsir is. */
  riwayat: { id: string; title: string; files: string[]; bytes: number }[];
  coreBytes: number;
  /** Added after the build (pipeline/ayah-redirects.ts): the size of the 604 mushaf pages. */
  pagesBytes?: number;
}

export const surahFile = (surah: number) => `/data/surah/${surah}.json`;
export const tafsirFile = (id: string, surah: number, chunk: number) => `/data/tafsir/${id}/${surah}-${chunk}.json`;
export const nuzulFile = (surah: number) => `/data/nuzul/${surah}.json`;
export const qiraatFile = (surah: number) => `/data/qiraat/${surah}.json`;
export const riwayaFile = (riwaya: string, surah: number) => `/data/riwaya/${riwaya}/${surah}.json`;

/** The quarter notes that cover an ayah. */
export const quartersOn = (quarters: QiraatQuarter[], surah: number, ayah: number) =>
  quarters.filter(([fs, fa, ts, ta]) => (fs < surah || (fs === surah && fa <= ayah)) && (ts > surah || (ts === surah && ayah <= ta)));

/** The entries of a surah's nuzul file that are on an ayah (an entry on ayahs 5–7 is on each). */
export const nuzulOn = <T extends [number, number, ...unknown[]]>(entries: T[], ayah: number) =>
  entries.filter(([from, to]) => from <= ayah && ayah <= to);

/** Target size of a tafsir chunk file (HTML bytes); a longer passage gets a chunk of its own. */
export const CHUNK_BYTES = 120_000;

/**
 * Splits a surah's passages (sorted by first ayah) into chunks of about `max` bytes of HTML,
 * keeping their order. Returns the chunks and, for each, the ayahs its passages cover.
 */
export function chunkPassages(passages: Passage[], max = CHUNK_BYTES): { refs: ChunkRef[]; chunks: Passage[][] } {
  const chunks: Passage[][] = [];
  let size = 0;
  for (const p of passages) {
    const bytes = new TextEncoder().encode(p[2]).length;
    if (!chunks.length || (size + bytes > max && chunks.at(-1)!.length)) {
      chunks.push([]);
      size = 0;
    }
    chunks.at(-1)!.push(p);
    size += bytes;
  }
  const refs = chunks.map((c, i): ChunkRef => [Math.min(...c.map((p) => p[0])), Math.max(...c.map((p) => p[1])), i]);
  return { refs, chunks };
}

/** The chunks that may hold a passage on this ayah. */
export const chunksFor = (refs: ChunkRef[] | undefined, ayah: number) => (refs ?? []).filter(([a, b]) => a <= ayah && ayah <= b);

/**
 * The passage that explains an ayah. Upstream passages occasionally overlap; the narrowest one
 * that contains the ayah is the most specific, so that is the one shown.
 */
export function pickPassage(passages: Passage[], ayah: number): Passage | undefined {
  let best: Passage | undefined;
  for (const p of passages) {
    if (p[0] > ayah || ayah > p[1]) continue;
    if (!best || p[1] - p[0] < best[1] - best[0] || (p[1] - p[0] === best[1] - best[0] && p[0] < best[0])) best = p;
  }
  return best;
}

// ---------- loading in the browser ----------

/** A loaded file, or why it could not be loaded; loaders never reject. */
export type Loaded<T> = { ok: true; data: T } | { ok: false; error: string };

// One promise per file for the session (React's use() needs the same promise on every render);
// a failed load is forgotten so that it can be retried.
const cache = new Map<string, Promise<Loaded<unknown>>>();

export function load<T>(path: string): Promise<Loaded<T>> {
  let p = cache.get(path) as Promise<Loaded<T>> | undefined;
  if (!p) {
    p = fetch(withBase(path))
      .then(async (r) => (r.ok ? { ok: true as const, data: (await r.json()) as T } : { ok: false as const, error: `HTTP ${r.status}` }))
      .catch((e: unknown) => ({ ok: false as const, error: String(e) }))
      .then((r) => {
        if (!r.ok) cache.delete(path);
        return r;
      });
    cache.set(path, p);
  }
  return p;
}
