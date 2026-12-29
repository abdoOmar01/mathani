// The data the ayah page (/ayah/?s=2&a=255) loads instead of being prerendered 6236 times:
// - /data/meta.json: surahs, tafsir books, waqf types, tajweed rules (one small file);
// - /data/surah/<n>.json: every ayah of a surah with its waqf and tajweed places and its غريب words,
//   and where each tafsir's passages for the surah are (which chunk file covers which ayahs);
// - /data/tafsir/<book>/<n>-<chunk>.json: a tafsir's passages for part of a surah, each once
//   (a passage explaining ayahs 1–5 is no longer repeated on five pages);
// - /data/nuzul/<n>.json: the surah's أسباب النزول and الناسخ والمنسوخ entries, only for surahs that
//   have any (an ayah's `nuzul` counts say whether to load it);
// - /data/riwaya/<riwaya>/<n>.json: the surah in another riwaya, Hafs ayah by Hafs ayah (RiwayaData);
//   /data/riwaya/<riwaya>/page/<n>.json: a page of that riwaya's own printed mushaf (RiwayaPage), read
//   by the riwaya reader (/riwaya/?r=warsh&p=50); /data/riwaya/<riwaya>/nav.json: where its surahs and
//   divisions start (RiwayaNav); /data/riwaya/<riwaya>/index.json: where each Hafs ayah is in it.
// - /data/qiraat/<n>.json: the surah's qira'at («البدور الزاهرة»): its items word by word, and the
//   lists and remarks the book gives at the end of each quarter that touches the surah.
// - /data/mutashabihat/<n>.json: المتشابه اللفظي of the surah's ayahs (MutashabihData): the places
//   other ayahs share their wording, with the words that differ, and al-Karmani's notes on the surah.
// Written at build time by route handlers (src/app/data/**) from data/quran.db; this module holds
// their shapes, the pure helpers both sides share, and the loaders the browser uses.
import { withBase } from "./base-path.ts";

/**
 * What /data/meta.json and /data/surah/ files hold, counted: raised by one whenever something is added to
 * them (a science, a field), and written in them as `v`. Copies saved on a device outlive the code that
 * made them, and one from before a science says nothing of it, which is not the same as the ayah having
 * none: load() asks for a new copy of an older one, and says so (`stale`) when it cannot be had. It also
 * tells a reader who downloaded the mushaf that there is more to download (OfflineNews).
 * 1: with الوقف والابتداء (files before it have no `v`).
 */
export const DATA_FORMAT = 1;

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
  v: number; // DATA_FORMAT
  surahs: MetaSurah[]; // index = surah - 1
  tafsirs: { id: string; title: string; author: string }[]; // in tab order
  waqfTypes: { key: string; code: string; symbol: string; name: string; rule: string }[];
  tajweedRules: { key: string; name: string; description: string; minor: 0 | 1 }[];
  /** The books of /data/nuzul/ files, for their credit lines. */
  nuzulBooks: { asbab: NuzulBook; naskh: NuzulBook };
  /** The qira'at book (/data/qiraat/), and the ten readers with their rawis, in order. */
  qiraat: { book: NuzulBook; readers: QiraatReader[] };
  /** The book of توجيه المتشابه (/data/mutashabihat/). */
  mutashabihBook: NuzulBook;
  /** The book of الوقف والابتداء (/data/waqf/). */
  waqfBook: NuzulBook;
  /** The riwayat other than Hafs whose text «القراءات» compares; those of prefs.ts have /data/riwaya/ files too. */
  riwayat: Riwaya[];
}

/** A riwaya of pipeline/riwayat.ts. */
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
export type RiwayaAyah = [
  ayah: number,
  words: string[],
  ends: [word: number, ayah: number][],
  diffs: [word: number, hafs: string, kind: "farsh" | "usul"][],
];
export interface RiwayaData {
  riwaya: string;
  surah: number;
  ayahs: RiwayaAyah[]; // every Hafs ayah of the surah, in order
}

/** How a riwaya's word differs from Hafs: 0 read as Hafs, 1 farsh, 2 usul (see riwaya_words.kind). */
export type DiffKind = 0 | 1 | 2;
/** A division starting on a word: 0 none, 1 a part of a hizb (quarter or eighth), 2 a hizb, 3 a juz. */
export type DivisionMark = 0 | 1 | 2 | 3;

/**
 * A word of a riwaya's page: its text (with its waqf sign); its surah and own ayah (0: al-Fatiha's
 * unnumbered basmala) and, when that ayah ends on it, the number (`end`); the Hafs ayah it falls in
 * (id and number) and the Hafs words of it it covers (from–to, as ayah_words counts them; -1 for a word
 * Hafs does not have); how it differs from Hafs and the Hafs words in its place; a division starting
 * on it; and the غريب entries it is in (space-separated keys of RiwayaPage.gharib, or "").
 */
export type RiwayaPageWord = [
  text: string,
  surah: number,
  ayah: number,
  end: number,
  hafsId: number,
  hafsAyah: number,
  from: number,
  to: number,
  kind: DiffKind,
  hafs: string,
  division: DivisionMark,
  gharib: string,
  mutashabih: string, // the keys of the spans it is in, as a Hafs word's data-mt (mutashabihWordKeys)
];

/** A line of a page: a surah's name, a basmala, or words (indexes first–last in RiwayaPage.words). */
export type RiwayaLine = ["name", surah: number] | ["basmala", surah: number] | ["text", first: number, last: number];

export interface RiwayaPage {
  riwaya: string;
  page: number;
  /** Where the page starts: its juz, and its part of a hizb counted from the start (hizb: part / parts). */
  juz: number;
  part: number;
  parts: 4 | 8;
  basmala: string; // as the riwaya writes it
  lines: RiwayaLine[];
  words: RiwayaPageWord[];
  /** For each Hafs ayah on the page (by id): its Hafs page, and its marks as in the Hafs reader. */
  hafs: Record<number, [page: number, asbab: number, naskh: number, farsh: number]>;
  gharib: Record<string, [words: string, meaning: string]>;
}

/** Where a riwaya's surahs and divisions start, by page, and its ayah count of each surah. */
export interface RiwayaNav {
  riwaya: string;
  parts: 4 | 8;
  ayahs: number[]; // index = surah - 1
  surahs: number[]; // the page each surah starts on
  juz: number[];
  hizb: number[];
  part: number[]; // every part of a hizb (quarter or eighth), from the first
}

/** Where each Hafs ayah (index = id - 1) is in a riwaya: the page of its first word, and its own ayah. */
export interface RiwayaIndex {
  pages: number[];
  ayahs: number[];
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
  /** How many places share the ayah's wording (pairs and repeated spans), and al-Karmani's notes on it; absent when none. */
  mutashabih?: [places: number, notes: number];
  /** How many places in the ayah al-Ashmuni rules on (/data/waqf/); absent when none. */
  stops?: number;
}

/** A chunk of one tafsir's passages in a surah: the ayahs its passages cover, and its file number. */
export type ChunkRef = [from: number, to: number, chunk: number];

export interface SurahData {
  v: number; // DATA_FORMAT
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

/** One reading of a ruling, split from the book's text (pipeline/qiraat.ts parseRuling). */
export type QiraatReading = [reading: string, rawis: string[], note: string];

/** How the printed mushafs write an item's words: the text, and the riwayat ("hafs", Riwaya.key). */
export type QiraatForm = [text: string, riwayat: string[]];

/**
 * An item of «البدور الزاهرة» on an ayah: the words it is about, the book's headword and text, its
 * kind, the readers it names and where, and its page (printed, and Shamela's id for the link).
 * `repeat`: the item was given at an earlier place too («في الموضعين»). A farsh item also has its
 * readings, rawi by rawi (null when the text does not split), and how each riwaya's text writes it.
 */
export type QiraatItem = [
  ayah: number, from: number, to: number, headword: string, text: string, kind: QiraatKind, readers: string[], names: NameSpan[], page: number, sourcePage: number, repeat: 0 | 1,
  readings: QiraatReading[] | null, forms: QiraatForm[] | null,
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

/**
 * The other place of a pair (المتشابه اللفظي): its surah and ayah, its words from word `start` (the
 * shared span with up to two words around it), the span (`from`..`to`, word indexes of the ayah) and
 * the indexes of its words that differ from this ayah's.
 */
export type MutashabihOther = [surah: number, ayah: number, start: number, words: string[], from: number, to: number, diffs: number[]];

/**
 * A place an ayah of the surah shares with another ayah: this ayah's span (word indexes) and its
 * words that differ, the other place, and how many words are the same in both.
 */
export type MutashabihPair = [ayah: number, from: number, to: number, diffs: number[], other: MutashabihOther, same: number];

/** A span repeated word for word in three places or more: its words, and every place. */
export type MutashabihGroup = [words: string[], places: [surah: number, ayah: number, from: number, to: number][]];

/**
 * An item of al-Karmani's «البرهان»: its number in the book, its ayah (null: on the surah as a
 * whole), its text (ayahs quoted in {braces}), where its quotes are ([start, end] in the text, then
 * surah, ayah and words), and its page (printed, and Shamela's id for the link).
 */
export type MutashabihNote = [
  seq: number, ayah: number | null, text: string, quotes: [start: number, end: number, surah: number, ayah: number, from: number, to: number][], page: number, sourcePage: number,
];

export interface MutashabihData {
  /** Pairs on the surah's ayahs, in ayah order; a pair of two of its ayahs is given from each. */
  pairs: MutashabihPair[];
  /** The repeated spans that have a place in the surah. */
  groups: MutashabihGroup[];
  notes: MutashabihNote[];
}

/**
 * A place al-Ashmuni rules on: the words he quotes (one stops after the last), his grades for it in his
 * own terms, the one he opens with first (none if he only discusses it), and whether it holds only on a
 * reading, a parsing or someone's view (or he gives more than one).
 */
export type WaqfStop = [ayah: number, from: number, to: number, grades: string[], conditional: 0 | 1];

/**
 * A paragraph of «منار الهدى»: the places it rules on, its text (ayahs quoted in {braces}; empty when it
 * is the grade alone), and its page (printed, and Shamela's id for the link).
 */
export type WaqfNote = [stops: WaqfStop[], text: string, page: number, sourcePage: number];

export interface WaqfData {
  /** In the book's order, which is the ayahs'. */
  notes: WaqfNote[];
}

/**
 * Everything a full offline copy needs besides the mushaf pages (/data/manifest.json). The sizes, and what
 * is said of the mushaf pages, are added after the build (pipeline/ayah-redirects.ts).
 */
export interface DataManifest {
  format: number; // DATA_FORMAT
  core: string[]; // paths under /data/, plus the indexes the app loads
  coreBytes?: number;
  tafsirs: { id: string; title: string; files: string[]; bytes?: number }[];
  /** The text in each other riwaya (/data/riwaya/), downloaded on its own as a tafsir is. */
  riwayat: { id: string; title: string; files: string[]; bytes?: number }[];
  /** The size of the 604 mushaf pages' files. */
  pagesBytes?: number;
  /** The names of what a turn to one of them loads, in its folder beside its HTML. */
  pagePayloads?: string[];
}

export const surahFile = (surah: number) => `/data/surah/${surah}.json`;
export const tafsirFile = (id: string, surah: number, chunk: number) => `/data/tafsir/${id}/${surah}-${chunk}.json`;
export const nuzulFile = (surah: number) => `/data/nuzul/${surah}.json`;
export const waqfFile = (surah: number) => `/data/waqf/${surah}.json`;
export const qiraatFile = (surah: number) => `/data/qiraat/${surah}.json`;
export const mutashabihFile = (surah: number) => `/data/mutashabihat/${surah}.json`;
export const riwayaFile = (riwaya: string, surah: number) => `/data/riwaya/${riwaya}/${surah}.json`;
export const riwayaPageFile = (riwaya: string, page: number) => `/data/riwaya/${riwaya}/page/${page}.json`;
export const riwayaNavFile = (riwaya: string) => `/data/riwaya/${riwaya}/nav.json`;
export const riwayaIndexFile = (riwaya: string) => `/data/riwaya/${riwaya}/index.json`;
/** The riwaya reader's page: /riwaya/?r=warsh&p=50 (#s2a66: an ayah, in the riwaya's own count). */
export const riwayaHref = (riwaya: string, page: number, anchor?: string) => `/riwaya/?r=${riwaya}&p=${page}${anchor ? `#${anchor}` : ""}`;

/** A riwaya's name for a part of a hizb: «ربع الحزب ٣», «ثلاثة أثمان الحزب ٣». */
export function partLabel(part: number, parts: 4 | 8, ar: (n: number) => string) {
  const hizb = Math.ceil(part / parts);
  const k = (part - 1) % parts;
  const name =
    parts === 4
      ? ["", "ربع ", "نصف ", "ثلاثة أرباع "][k]
      : ["", "ثمن ", "ربع ", "ثلاثة أثمان ", "نصف ", "خمسة أثمان ", "ثلاثة أرباع ", "سبعة أثمان "][k];
  return `${name}الحزب ${ar(hizb)}`;
}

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

/**
 * A loaded file, or why it could not be loaded; loaders never reject. `stale`: a copy from an older
 * version of the app, which may lack what this one shows (DATA_FORMAT), with no newer to be had.
 */
export type Loaded<T> = { ok: true; data: T; stale?: boolean } | { ok: false; error: string };

export const META_FILE = "/data/meta.json";
/** The files that say which sciences an ayah has: they carry `v`. */
const isVersioned = (path: string) => path === META_FILE || path.startsWith("/data/surah/");
/** Whether a file was made before what this version of the app expects in it. */
export const isOld = (path: string, data: unknown) => isVersioned(path) && ((data as { v?: number } | null)?.v ?? 0) < DATA_FORMAT;

/** How long a new copy of an old file is waited for, before the old one is shown (ms). */
const RENEW_MS = 2000;

// One promise per file for the session (React's use() needs the same promise on every render);
// a failed load is forgotten so that it can be retried.
const cache = new Map<string, Promise<Loaded<unknown>>>();
// The files whose load has finished, for peek().
const loaded = new Map<string, unknown>();
// The files shown from an old copy.
const stale = new Set<string>();
const listeners = new Set<() => void>();

async function get(path: string, init?: RequestInit): Promise<Loaded<unknown>> {
  try {
    const r = await fetch(withBase(path), init);
    return r.ok ? { ok: true, data: (await r.json()) as unknown } : { ok: false, error: `HTTP ${r.status}` };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

/**
 * A new copy of an old file. "no-cache" has the service worker ask the network, and answer with its copy only
 * if there is none (public/sw.js). One that comes too late takes the old one's place (subscribeRenewed).
 */
async function renewed(path: string, old: Loaded<unknown>): Promise<Loaded<unknown>> {
  const asked = get(path, { cache: "no-cache" }).then((r) => (r.ok && !isOld(path, r.data) ? r : undefined));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), RENEW_MS);
  });
  const fresh = await Promise.race([asked, late]);
  clearTimeout(timer);
  if (fresh) return fresh;
  stale.add(path);
  void asked.then((r) => {
    if (!r || !stale.delete(path)) return;
    loaded.set(path, r.data);
    cache.set(path, Promise.resolve(r));
    for (const fn of listeners) fn();
  });
  return { ...old, stale: true } as Loaded<unknown>;
}

export function load<T>(path: string): Promise<Loaded<T>> {
  let p = cache.get(path) as Promise<Loaded<T>> | undefined;
  if (!p) {
    p = get(path)
      .then((r) => (r.ok && isOld(path, r.data) ? renewed(path, r) : r))
      .then((r) => {
        if (r.ok) loaded.set(path, r.data);
        else cache.delete(path);
        return r as Loaded<T>;
      });
    cache.set(path, p);
  }
  return p;
}

/** Has the files shown from an old copy asked for again: at a tap, or once the connection is back. */
export function renewStale() {
  if (!stale.size) return;
  for (const path of stale) cache.delete(path);
  stale.clear();
  for (const fn of listeners) fn();
}
if (typeof window !== "undefined") window.addEventListener("online", renewStale);

/** Tells when files shown from an old copy are to be loaded again. */
export function subscribeRenewed(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

/**
 * A file load() has already brought in, at once (undefined until then): lets a component render
 * data that is already here in its first render, with no loading state in between.
 */
export const peek = <T>(path: string) => loaded.get(path) as T | undefined;
