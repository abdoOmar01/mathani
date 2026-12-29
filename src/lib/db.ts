import "server-only";
import { DatabaseSync, type StatementSync } from "node:sqlite";
import { join } from "node:path";
import {
  DATA_FORMAT,
  META_FILE,
  chunkPassages,
  nuzulFile,
  nuzulOn,
  mutashabihFile,
  qiraatFile,
  riwayaFile,
  riwayaIndexFile,
  riwayaNavFile,
  riwayaPageFile,
  surahFile,
  tafsirFile,
  waqfFile,
  type AyahData,
  type DataManifest,
  type DiffKind,
  type DivisionMark,
  type DataMeta,
  type MutashabihData,
  type MutashabihGroup,
  type MutashabihNote,
  type MutashabihPair,
  type NaskhClaim,
  type NuzulBook,
  type NuzulData,
  type Passage,
  type QiraatData,
  type QiraatItem,
  type QiraatQuarter,
  type Riwaya,
  type RiwayaAyah,
  type RiwayaData,
  type RiwayaIndex,
  type RiwayaLine,
  type RiwayaNav,
  type RiwayaPage,
  type RiwayaPageWord,
  type Sabab,
  type SurahData,
  type TafsirChunk,
  type WaqfData,
  type WaqfNote,
  type WaqfStop,
} from "@/lib/ayah-data";
import { gharibKey } from "@/lib/gharib";
import { mutashabihKey, type MutashabihSpan } from "@/lib/mutashabih";
import { tokenize } from "@/lib/quran-text";
import { waqfNoteText } from "@/lib/waqf";

// Read-only access to data/quran.db (built by `npm run data`). Used at build time to prerender pages.

export interface Surah {
  id: number;
  name_ar: string;
  name_translit: string;
  name_en: string;
  revelation_type: "Meccan" | "Medinan";
  revelation_order: number;
  ayah_count: number;
  rukus: number;
  basmala: string | null;
}

export interface Ayah {
  id: number;
  surah: number;
  ayah: number;
  text_uthmani: string;
  text_simple: string;
  juz: number;
  hizb_quarter: number;
  page: number;
  manzil: number;
  sajda: "recommended" | "obligatory" | null;
}

export interface WaqfType {
  key: string;
  code: string;
  symbol: string;
  name: string;
  rule: string;
}

/** One of the 15 lines of a mushaf page (see mushaf_lines in pipeline/build-db.ts). */
export interface MushafLine {
  page: number;
  line: number;
  kind: "surah_name" | "basmala" | "text";
  surah: number;
  /** Text lines: first and last position, as ayah id + word index (= word count: the end sign). */
  first_ayah: number | null;
  first_word: number | null;
  last_ayah: number | null;
  last_word: number | null;
  centered: 0 | 1;
}

export interface TajweedRule {
  key: string;
  name: string;
  description: string;
  minor: 0 | 1; // in nearly every ayah: folded away on the ayah page
}

export interface Source {
  id: string;
  kind: string;
  title: string;
  author: string | null;
  author_death_hijri: number | null;
  description: string | null;
  license: string | null;
  url: string | null;
  notice: string | null;
  synced_at: string | null; // last Quran Foundation Content Sync, for synced sources
}

let db: DatabaseSync | undefined;
const statements = new Map<string, StatementSync>();

function stmt(sql: string): StatementSync {
  // QURAN_DATA_DIR matches pipeline/common.ts (used by tests); default: ./data
  const dir = process.env.QURAN_DATA_DIR ?? join(process.cwd(), "data");
  db ??= new DatabaseSync(join(dir, "quran.db"), { readOnly: true });
  let s = statements.get(sql);
  if (!s) {
    s = db.prepare(sql);
    statements.set(sql, s);
  }
  return s;
}

const rows = <T>(sql: string, ...params: (string | number)[]) =>
  stmt(sql).all(...params) as unknown as T[];
const row = <T>(sql: string, ...params: (string | number)[]) =>
  stmt(sql).get(...params) as unknown as T | undefined;

export const getSurahs = () => rows<Surah>("SELECT * FROM surahs ORDER BY id");

export const getSurah = (id: number) => row<Surah>("SELECT * FROM surahs WHERE id = ?", id);

export const getAyahsOfSurah = (surah: number) =>
  rows<Ayah>("SELECT * FROM ayahs WHERE surah = ? ORDER BY ayah", surah);

export const getAyahsOfJuz = (juz: number) =>
  rows<Ayah>("SELECT * FROM ayahs WHERE juz = ? ORDER BY id", juz);

export const getJuzStarts = () =>
  rows<{ juz: number; surah: number; ayah: number; page: number }>(
    "SELECT juz, surah, ayah, page FROM ayahs WHERE id IN (SELECT min(id) FROM ayahs GROUP BY juz) ORDER BY juz",
  );

/** Where each hizb quarter (1–240) starts; a juz is 8 quarters, so juz n starts at quarter 8n − 7. */
export const getHizbQuarterStarts = () =>
  rows<{ quarter: number; surah: number; ayah: number; page: number }>(
    "SELECT hizb_quarter AS quarter, surah, ayah, page FROM ayahs WHERE id IN (SELECT min(id) FROM ayahs GROUP BY hizb_quarter) ORDER BY hizb_quarter",
  );

/** The mushaf page each surah starts on; index = surah - 1. */
export const getSurahStartPages = () =>
  rows<{ page: number }>("SELECT min(page) AS page FROM ayahs GROUP BY surah ORDER BY surah").map((r) => r.page);

export const getWaqfTypes = () => rows<WaqfType>("SELECT * FROM waqf_types");


export const getTajweedRules = () => rows<TajweedRule>("SELECT key, name, description, minor FROM tajweed_rules ORDER BY sort");

/** Per rule: how often it occurs, and its first place in the mushaf (for the /tajweed reference). */
export const getTajweedStats = () =>
  rows<{ rule: string; n: number; surah: number; ayah: number; text_uthmani: string; word_from: number; word_to: number }>(
    `SELECT t.rule, c.n, a.surah, a.ayah, a.text_uthmani, t.word_from, t.word_to
     FROM (SELECT rule, count(*) n, min(rowid) first FROM tajweed_marks WHERE riwaya = 'hafs' GROUP BY rule) c
     JOIN tajweed_marks t ON t.rowid = c.first JOIN ayahs a ON a.id = t.ayah_id`,
  );

export const getSources = () => rows<Source>("SELECT * FROM sources ORDER BY rowid");

/** Waqf types keyed by their mark character, for rendering. */
export const getWaqfTypeMap = () => new Map(getWaqfTypes().map((w) => [w.code, w]));

export const getAyahsOfPage = (page: number) =>
  rows<Ayah>("SELECT * FROM ayahs WHERE page = ? ORDER BY id", page);

/** A tajweed place down to its letters: [rule, word_from, word_to, char_from, char_to] (see tajweed_marks). */
export type TajweedPlace = [rule: string, from: number, to: number, charFrom: number, charTo: number];

/** The tajweed places (Hafs) in the ayahs of a mushaf page, by ayah id. */
export function getTajweedOfPage(page: number) {
  const marks = rows<{ ayah_id: number; rule: string; word_from: number; word_to: number; char_from: number; char_to: number }>(
    `SELECT t.ayah_id, t.rule, t.word_from, t.word_to, t.char_from, t.char_to
     FROM tajweed_marks t JOIN ayahs a ON a.id = t.ayah_id
     WHERE t.riwaya = 'hafs' AND a.page = ? ORDER BY t.ayah_id, t.word_from, t.char_from`,
    page,
  );
  const out = new Map<number, TajweedPlace[]>();
  for (const m of marks) {
    const list = out.get(m.ayah_id) ?? [];
    list.push([m.rule, m.word_from, m.word_to, m.char_from, m.char_to]);
    out.set(m.ayah_id, list);
  }
  return out;
}

/** The located غريب entries (السراج) of the ayahs of a mushaf page, in the book's order per ayah. */
export const getGharibOfPage = (page: number) =>
  rows<{ ayah_id: number; surah: number; ayah: number; seq: number; meaning: string; word_from: number; word_to: number }>(
    `SELECT e.ayah_id, a.surah, a.ayah, e.seq, e.meaning, e.word_from, e.word_to
     FROM gharib_entries e JOIN ayahs a ON a.id = e.ayah_id
     WHERE e.source_id = 'asseraj' AND a.page = ? AND e.word_from IS NOT NULL ORDER BY e.ayah_id, e.seq`,
    page,
  );

/** The ayahs of a mushaf page that have أسباب النزول / الناسخ والمنسوخ entries: ayah id -> [asbab, naskh]. */
export function getNuzulMarksOfPage(page: number): Map<number, [asbab: number, naskh: number]> {
  const counts = rows<{ id: number; asbab: number; naskh: number }>(
    `SELECT a.id,
       (SELECT count(*) FROM asbab_nuzul e WHERE e.surah = a.surah AND a.ayah BETWEEN e.ayah_from AND e.ayah_to) asbab,
       (SELECT count(*) FROM naskh_entries e WHERE e.surah = a.surah AND a.ayah BETWEEN e.ayah_from AND e.ayah_to) naskh
     FROM ayahs a WHERE a.page = ?`,
    page,
  );
  return new Map(counts.filter((c) => c.asbab || c.naskh).map((c) => [c.id, [c.asbab, c.naskh]]));
}

export const getMushafLines = (page: number) =>
  rows<MushafLine>("SELECT * FROM mushaf_lines WHERE page = ? ORDER BY line", page);

/** Compact data for client-side search: surah names/counts and every ayah's simple text. */
export function getSearchIndex() {
  const surahs = getSurahs();
  const ayahs = rows<{ text_simple: string; page: number }>("SELECT text_simple, page FROM ayahs ORDER BY id");
  const texts = ayahs.map((r) =>
    // Drop standalone pause/hizb/sajda marks: only letters and spaces remain.
    r.text_simple
      .split(" ")
      .filter((w) => w && !/^[ۖ-ۭ]+$/.test(w))
      .join(" "),
  );
  return {
    names: surahs.map((s) => s.name_ar),
    counts: surahs.map((s) => s.ayah_count),
    starts: getSurahStartPages(),
    texts,
    pages: ayahs.map((r) => r.page),
  };
}
export type SearchIndex = ReturnType<typeof getSearchIndex>;

/**
 * Compact data for the navigation sidebar (<NavDrawer>): per surah [name, ayah count, Meccan (1)
 * or Medinan (0), start page]; per hizb quarter [surah, ayah, page].
 */
export function getNavIndex() {
  const starts = getSurahStartPages();
  const quarters = getHizbQuarterStarts();
  if (quarters.length !== 240) throw new Error(`expected 240 hizb quarters, got ${quarters.length}`);
  // Juz n must start where its first quarter does (the sidebar relies on it).
  for (const j of getJuzStarts()) {
    const q = quarters[(j.juz - 1) * 8];
    if (q.surah !== j.surah || q.ayah !== j.ayah) throw new Error(`juz ${j.juz} does not start at quarter ${(j.juz - 1) * 8 + 1}`);
  }
  return {
    surahs: getSurahs().map((s, i) => [s.name_ar, s.ayah_count, s.revelation_type === "Meccan" ? 1 : 0, starts[i]] as const),
    quarters: quarters.map((q) => [q.surah, q.ayah, q.page] as const),
  };
}
export type NavIndex = ReturnType<typeof getNavIndex>;

// ---------- data files for the ayah page (src/lib/ayah-data.ts, src/app/data/**) ----------

/** Every tafsir passage of a surah, per tafsir, split into chunk files. Computed once per build. */
const tafsirChunksOf = (() => {
  const memo = new Map<number, Map<string, ReturnType<typeof chunkPassages>>>();
  return (surah: number) => {
    let bySource = memo.get(surah);
    if (!bySource) {
      bySource = new Map();
      for (const { id } of getTafsirSources()) {
        const passages = rows<{ ayah_from: number; ayah_to: number; html: string }>(
          "SELECT ayah_from, ayah_to, html FROM tafsir_entries WHERE source_id = ? AND surah = ? ORDER BY ayah_from, ayah_to",
          id,
          surah,
        ).map((r): Passage => [r.ayah_from, r.ayah_to, r.html]);
        bySource.set(id, chunkPassages(passages));
      }
      memo.set(surah, bySource);
    }
    return bySource;
  };
})();

export const getTafsirSources = () =>
  rows<{ id: string; title: string; author: string }>("SELECT id, title, author FROM sources WHERE kind = 'tafsir' ORDER BY rowid");

export function getDataMeta(): DataMeta {
  const starts = getSurahStartPages();
  return {
    v: DATA_FORMAT,
    surahs: getSurahs().map((s, i) => ({
      name: s.name_ar,
      translit: s.name_translit,
      en: s.name_en,
      meccan: s.revelation_type === "Meccan",
      order: s.revelation_order,
      ayahs: s.ayah_count,
      page: starts[i],
    })),
    tafsirs: getTafsirSources(),
    waqfTypes: getWaqfTypes(),
    tajweedRules: getTajweedRules(),
    nuzulBooks: { asbab: nuzulBook("asbab"), naskh: nuzulBook("naskh") },
    qiraat: {
      book: nuzulBook("qiraat"),
      readers: getQiraatReaders(),
    },
    riwayat: getRiwayat(),
    mutashabihBook: nuzulBook("mutashabih"),
    waqfBook: nuzulBook("waqf"),
  };
}

function nuzulBook(kind: "asbab" | "naskh" | "qiraat" | "mutashabih" | "waqf"): NuzulBook {
  const s = row<{ title: string; author: string; url: string }>("SELECT title, author, url FROM sources WHERE kind = ? ORDER BY rowid", kind);
  if (!s) throw new Error(`no ${kind} source in quran.db`);
  return s;
}

/** The surahs that have أسباب النزول or الناسخ والمنسوخ entries (those with a /data/nuzul/ file). */
export const getNuzulSurahs = () =>
  rows<{ surah: number }>("SELECT surah FROM asbab_nuzul UNION SELECT surah FROM naskh_entries ORDER BY surah").map((r) => r.surah);

export function getNuzulData(surah: number): NuzulData {
  const json = <T>(s: string) => JSON.parse(s) as T;
  const asbab = rows<{ ayah_from: number; ayah_to: number; quote: string; text: string; footnotes: string; page: number; source_page: number }>(
    "SELECT * FROM asbab_nuzul WHERE surah = ? ORDER BY seq",
    surah,
  ).map((r): Sabab => [r.ayah_from, r.ayah_to, r.quote, json(r.text), json(r.footnotes), r.page, r.source_page]);
  const naskh = rows<{ ayah_from: number; ayah_to: number; text: string; footnotes: string; page: number; source_page: number; abrogating_ref: string | null; position: NaskhClaim[7] }>(
    `SELECT e.*, o.abrogating_ref, o.position FROM naskh_entries e JOIN naskh_opinions o ON o.entry_id = e.id
     WHERE e.surah = ? ORDER BY e.seq`,
    surah,
  ).map((r): NaskhClaim => [r.ayah_from, r.ayah_to, json(r.text), json(r.footnotes), r.page, r.source_page, r.abrogating_ref?.split(" ") ?? [], r.position]);
  return { asbab, naskh };
}

/** الوقف والابتداء in a surah (/data/waqf/<n>.json). */
export function getWaqfData(surah: number): WaqfData {
  const stops = new Map<number, WaqfStop[]>();
  for (const s of rows<{ note_id: number; ayah: number; word_from: number; word_to: number; grades: string; conditional: 0 | 1 }>(
    `SELECT s.*, a.ayah FROM waqf_stops s JOIN ayahs a ON a.id = s.ayah_id WHERE a.surah = ? ORDER BY s.rowid`,
    surah,
  )) {
    const of = stops.get(s.note_id) ?? [];
    of.push([s.ayah, s.word_from, s.word_to, JSON.parse(s.grades) as string[], s.conditional]);
    stops.set(s.note_id, of);
  }
  const notes = rows<{ id: number; text: string; page: number; source_page: number }>(
    "SELECT id, text, page, source_page FROM waqf_notes WHERE surah = ? ORDER BY id",
    surah,
  ).map((n): WaqfNote => [stops.get(n.id) ?? [], waqfNoteText(n.text), n.page, n.source_page]);
  return { notes };
}

/** The qira'at of a surah (/data/qiraat/<n>.json): its items, and the quarter notes that touch it. */
export function getQiraatData(surah: number): QiraatData {
  const json = <T>(s: string) => JSON.parse(s) as T;
  const items = rows<{ ayah: number; word_from: number; word_to: number; headword: string; text: string; kind: QiraatItem[5]; readers: string; names: string; page: number; source_page: number; repeat: 0 | 1; readings: string | null; forms: string | null }>(
    `SELECT a.ayah, e.word_from, e.word_to, e.headword, e.text, e.kind, e.readers, e.names, e.page, e.source_page, e.repeat, e.readings, e.forms
     FROM qiraat_entries e JOIN ayahs a ON a.id = e.ayah_id WHERE a.surah = ? ORDER BY e.seq, e.ayah_id`,
    surah,
  ).map((r): QiraatItem => [r.ayah, r.word_from, r.word_to, r.headword, r.text, r.kind, r.readers ? r.readers.split(" ") : [], json(r.names), r.page, r.source_page, r.repeat, r.readings ? json(r.readings) : null, r.forms ? json(r.forms) : null]);
  const quarters = rows<{ fs: number; fa: number; ts: number; ta: number; title: string; lines: string; names: string; page: number; source_page: number }>(
    `SELECT f.surah fs, f.ayah fa, t.surah ts, t.ayah ta, q.title, q.lines, q.names, q.page, q.source_page
     FROM qiraat_quarters q JOIN ayahs f ON f.id = q.from_ayah_id JOIN ayahs t ON t.id = q.to_ayah_id
     WHERE f.surah <= ? AND t.surah >= ? ORDER BY q.seq`,
    surah,
    surah,
  ).map((r): QiraatQuarter => [r.fs, r.fa, r.ts, r.ta, r.title, json(r.lines), json(r.names), r.page, r.source_page]);
  return { items, quarters };
}

// ---------- المتشابه اللفظي ----------

/** Words of the other place shown around its span, on each side. */
const CONTEXT = 2;

interface PairRow {
  id: number;
  ayah_a: number;
  from_a: number;
  to_a: number;
  ayah_b: number;
  from_b: number;
  to_b: number;
  diffs_a: string;
  diffs_b: string;
  same: number;
}

let ayahRefs: { surah: number; ayah: number }[] | undefined;
/** surah and ayah of an ayah id. */
function refOf(id: number) {
  ayahRefs ??= [{ surah: 0, ayah: 0 }, ...rows<{ surah: number; ayah: number }>("SELECT surah, ayah FROM ayahs ORDER BY id")];
  return ayahRefs[id];
}

/** The pairs on the given ayahs (ids from..to), each seen from the ayah in range (both, if both are). */
function pairsOn(from: number, to: number): { id: number; ayah: number; span: [number, number]; diffs: number[]; other: number; otherSpan: [number, number]; otherDiffs: number[]; same: number }[] {
  const list = rows<PairRow>(
    "SELECT * FROM mutashabih_pairs WHERE ayah_a BETWEEN ? AND ? OR ayah_b BETWEEN ? AND ?",
    from, to, from, to,
  );
  const out = [];
  for (const p of list) {
    const da = JSON.parse(p.diffs_a) as number[];
    const db = JSON.parse(p.diffs_b) as number[];
    if (p.ayah_a >= from && p.ayah_a <= to)
      out.push({ id: p.id, ayah: p.ayah_a, span: [p.from_a, p.to_a] as [number, number], diffs: da, other: p.ayah_b, otherSpan: [p.from_b, p.to_b] as [number, number], otherDiffs: db, same: p.same });
    if (p.ayah_b >= from && p.ayah_b <= to)
      out.push({ id: p.id, ayah: p.ayah_b, span: [p.from_b, p.to_b] as [number, number], diffs: db, other: p.ayah_a, otherSpan: [p.from_a, p.to_a] as [number, number], otherDiffs: da, same: p.same });
  }
  // Near matches first (the places to tell apart), then the longest.
  return out.sort((x, y) => x.ayah - y.ayah || Number(!x.diffs.length && !x.otherDiffs.length) - Number(!y.diffs.length && !y.otherDiffs.length) || y.same - x.same);
}

/** The repeated spans with a place among ayah ids from..to: group id -> its places (ayah id, from, to). */
function groupsOn(from: number, to: number): Map<number, [number, number, number][]> {
  const ids = rows<{ group_id: number }>("SELECT DISTINCT group_id FROM mutashabih_group_places WHERE ayah_id BETWEEN ? AND ? ORDER BY group_id", from, to);
  const out = new Map<number, [number, number, number][]>();
  for (const { group_id } of ids) {
    out.set(
      group_id,
      rows<{ ayah_id: number; word_from: number; word_to: number }>(
        "SELECT ayah_id, word_from, word_to FROM mutashabih_group_places WHERE group_id = ? ORDER BY ayah_id, word_from",
        group_id,
      ).map((r) => [r.ayah_id, r.word_from, r.word_to]),
    );
  }
  return out;
}

/**
 * A surah's pairs and repeated spans in the order of its data file: the reader's marks name them by
 * their index there (mutashabihKey), so both are built from this.
 */
const similarCache = new Map<number, { pairs: ReturnType<typeof pairsOn>; groups: [number, number, number][][] }>();
function similarOfSurah(surah: number) {
  let out = similarCache.get(surah);
  if (!out) {
    const ayahs = getAyahsOfSurah(surah);
    const [first, last] = [ayahs[0].id, ayahs.at(-1)!.id];
    out = { pairs: pairsOn(first, last), groups: [...groupsOn(first, last).values()] };
    similarCache.set(surah, out);
  }
  return out;
}

/** المتشابه اللفظي of a surah (/data/mutashabihat/<n>.json). */
export function getMutashabihData(surah: number): MutashabihData {
  const similar = similarOfSurah(surah);
  const pairs = similar.pairs.map((p): MutashabihPair => {
    const words = ayahWordsOf(p.other);
    const start = Math.max(0, p.otherSpan[0] - CONTEXT);
    const end = Math.min(words.length - 1, p.otherSpan[1] + CONTEXT);
    const o = refOf(p.other);
    return [refOf(p.ayah).ayah, p.span[0], p.span[1], p.diffs, [o.surah, o.ayah, start, words.slice(start, end + 1), p.otherSpan[0], p.otherSpan[1], p.otherDiffs], p.same];
  });
  const groups = similar.groups.map((places): MutashabihGroup => {
    const [id, from, to] = places[0];
    return [ayahWordsOf(id).slice(from, to + 1), places.map(([a, f, t]) => [refOf(a).surah, refOf(a).ayah, f, t])];
  });
  const notes = rows<{ seq: number; ayah_id: number | null; text: string; quotes: string; page: number; source_page: number }>(
    "SELECT seq, ayah_id, text, quotes, page, source_page FROM mutashabih_notes WHERE surah = ? ORDER BY seq",
    surah,
  ).map((n): MutashabihNote => [
    n.seq,
    n.ayah_id === null ? null : refOf(n.ayah_id).ayah,
    n.text,
    (JSON.parse(n.quotes) as number[][]).map(([start, end, id, from, to]) => [start, end, refOf(id).surah, refOf(id).ayah, from, to]),
    n.page,
    n.source_page,
  ]);
  return { pairs, groups, notes };
}

/** How many similar places (pairs and repeated spans) and notes each ayah of a surah has: ayah -> counts. */
function mutashabihCounts(surah: number): Map<number, [number, number]> {
  const ayahs = getAyahsOfSurah(surah);
  const first = ayahs[0].id;
  const last = ayahs.at(-1)!.id;
  const out = new Map<number, [number, number]>();
  const bump = (id: number, k: 0 | 1, by = 1) => {
    const a = refOf(id).ayah;
    const c = out.get(a) ?? [0, 0];
    c[k] += by;
    out.set(a, c);
  };
  for (const p of pairsOn(first, last)) bump(p.ayah, 0);
  for (const places of groupsOn(first, last).values()) for (const [id] of places) if (id >= first && id <= last) bump(id, 0);
  for (const n of rows<{ ayah_id: number }>("SELECT ayah_id FROM mutashabih_notes WHERE surah = ? AND ayah_id IS NOT NULL", surah)) bump(n.ayah_id, 1);
  return out;
}

/**
 * The similar places on the words of a mushaf page, for the reader's marks: per ayah id, its spans
 * ([from, to, key, the indexes of its words that differ]). The popup reads what a key names from
 * the surah's data file.
 */
export type MutashabihSpans = Map<number, MutashabihSpan[]>;

export function getMutashabihOfPage(page: number): MutashabihSpans {
  const ids = rows<{ id: number }>("SELECT id FROM ayahs WHERE page = ? ORDER BY id", page).map((r) => r.id);
  return ids.length ? mutashabihOfAyahs(ids[0], ids.at(-1)!) : new Map();
}

/** getMutashabihOfPage for the ayahs from–to (ids): the riwaya reader's pages are not Hafs pages. */
function mutashabihOfAyahs(from: number, to: number): MutashabihSpans {
  const spans: MutashabihSpans = new Map();
  const add = (id: number, span: MutashabihSpan) => spans.set(id, [...(spans.get(id) ?? []), span]);
  for (let surah = refOf(from).surah; surah <= refOf(to).surah; surah++) {
    const { pairs, groups } = similarOfSurah(surah);
    pairs.forEach((p, i) => {
      if (p.ayah >= from && p.ayah <= to) add(p.ayah, [p.span[0], p.span[1], mutashabihKey(surah, "p", i), p.diffs]);
    });
    groups.forEach((places, i) => {
      for (const [a, f, t] of places) if (a >= from && a <= to && refOf(a).surah === surah) add(a, [f, t, mutashabihKey(surah, "g", i), []]);
    });
  }
  return spans;
}

/** How many similar places the Quran has, for /mutashabihat. */
export function getMutashabihStats() {
  return row<{ pairs: number; differ: number; groups: number; notes: number }>(
    `SELECT (SELECT count(*) FROM mutashabih_pairs) pairs,
       (SELECT count(*) FROM mutashabih_pairs WHERE diffs_a != '[]' OR diffs_b != '[]') differ,
       (SELECT count(*) FROM mutashabih_groups) groups,
       (SELECT count(*) FROM mutashabih_notes) notes`,
  )!;
}

/** The riwayat other than Hafs (pipeline/riwayat.ts), in order: all whose text «القراءات» compares. */
export function getRiwayat(): Riwaya[] {
  return rows<Riwaya>("SELECT key, rawi, name, short, ayah_count ayahs FROM riwayat ORDER BY sort");
}

/** Those of them that can be read in the app (RIWAYAT in src/lib/prefs.ts): only they have /data/riwaya/ files. */
export function getReaderRiwayat(): Riwaya[] {
  return rows<Riwaya>("SELECT key, rawi, name, short, ayah_count ayahs FROM riwayat WHERE reader = 1 ORDER BY sort");
}

/** A page of a riwaya's own printed mushaf, for the riwaya reader (see RiwayaPage). */
export function getRiwayaPage(riwaya: string, page: number): RiwayaPage {
  const r = row<{ parts: 4 | 8; basmala: string }>("SELECT parts, basmala FROM riwayat WHERE key = ?", riwaya)!;
  const at = row<{ juz: number; part: number }>("SELECT juz, part FROM riwaya_pages WHERE riwaya = ? AND page = ?", riwaya, page)!;
  const words = rows<{
    pos: number;
    text: string;
    surah: number;
    ayah: number;
    ayah_end: number | null;
    hafs_ayah_id: number;
    hafs_ayah: number;
    hafs_from: number | null;
    hafs_to: number | null;
    kind: string | null;
    hafs_form: string | null;
    division: string | null;
  }>(
    `SELECT w.pos, w.text, w.surah, w.ayah, w.ayah_end, w.hafs_ayah_id, a.ayah hafs_ayah, w.hafs_from, w.hafs_to, w.kind, w.hafs_form, w.division
     FROM riwaya_words w JOIN ayahs a ON a.id = w.hafs_ayah_id WHERE w.riwaya = ? AND w.page = ? ORDER BY w.pos`,
    riwaya,
    page,
  );
  const first = words[0].pos;
  const [fromId, toId] = [words[0].hafs_ayah_id, words.at(-1)!.hafs_ayah_id];
  // The غريب entries of the page's Hafs ayahs, on the riwaya's words that cover their words.
  const gharib: RiwayaPage["gharib"] = {};
  const entries = new Map<number, { key: string; from: number; to: number }[]>();
  for (const g of rows<{ ayah_id: number; surah: number; ayah: number; seq: number; meaning: string; word_from: number; word_to: number }>(
    `SELECT e.ayah_id, a.surah, a.ayah, e.seq, e.meaning, e.word_from, e.word_to
     FROM gharib_entries e JOIN ayahs a ON a.id = e.ayah_id
     WHERE e.source_id = 'asseraj' AND e.ayah_id BETWEEN ? AND ? AND e.word_from IS NOT NULL ORDER BY e.ayah_id, e.seq`,
    fromId,
    toId,
  )) {
    const key = gharibKey(g.surah, g.ayah, g.seq);
    gharib[key] = [(ayahWordsOf(g.ayah_id).slice(g.word_from, g.word_to + 1)).join(" "), g.meaning];
    entries.set(g.ayah_id, [...(entries.get(g.ayah_id) ?? []), { key, from: g.word_from, to: g.word_to }]);
  }
  const gharibOf = (w: (typeof words)[number]) => {
    if (w.hafs_from === null) return "";
    const keys = (entries.get(w.hafs_ayah_id) ?? []).filter((e) => e.from <= w.hafs_to! && w.hafs_from! <= e.to).map((e) => e.key);
    return keys.join(" ");
  };
  // The spans other ayahs share (المتشابه اللفظي), the same way: a word differs if a Hafs word it covers does.
  const similar = mutashabihOfAyahs(fromId, toId);
  const similarOf = (w: (typeof words)[number]) => {
    if (w.hafs_from === null) return "";
    const [wf, wt] = [w.hafs_from, w.hafs_to!];
    const keys = (similar.get(w.hafs_ayah_id) ?? [])
      .filter(([f, t]) => f <= wt && wf <= t)
      .map(([, , k, diffs]) => (diffs.some((d) => d >= wf && d <= wt) ? `${k}*` : k));
    return [...new Set(keys)].join(" ");
  };
  const hafs: RiwayaPage["hafs"] = {};
  for (const a of rows<{ id: number; page: number; asbab: number; naskh: number; farsh: number }>(
    `SELECT a.id, a.page,
       (SELECT count(*) FROM asbab_nuzul e WHERE e.surah = a.surah AND a.ayah BETWEEN e.ayah_from AND e.ayah_to) asbab,
       (SELECT count(*) FROM naskh_entries e WHERE e.surah = a.surah AND a.ayah BETWEEN e.ayah_from AND e.ayah_to) naskh,
       (SELECT count(*) FROM qiraat_entries e WHERE e.ayah_id = a.id AND e.kind = 'farsh') farsh
     FROM ayahs a WHERE a.id BETWEEN ? AND ?`,
    fromId,
    toId,
  )) {
    hafs[a.id] = [a.page, a.asbab, a.naskh, a.farsh];
  }
  const lines = rows<{ kind: string; surah: number | null; first_pos: number | null; last_pos: number | null }>(
    "SELECT kind, surah, first_pos, last_pos FROM riwaya_lines WHERE riwaya = ? AND page = ? ORDER BY line",
    riwaya,
    page,
  ).map((l): RiwayaLine =>
    l.kind === "text" ? ["text", l.first_pos! - first, l.last_pos! - first] : [l.kind === "basmala" ? "basmala" : "name", l.surah!],
  );
  const KIND: Record<string, DiffKind> = { farsh: 1, usul: 2 };
  const DIV: Record<string, DivisionMark> = { part: 1, hizb: 2, juz: 3 };
  return {
    riwaya,
    page,
    juz: at.juz,
    part: at.part,
    parts: r.parts,
    basmala: r.basmala,
    lines,
    words: words.map((w): RiwayaPageWord => [
      w.text,
      w.surah,
      w.ayah,
      w.ayah_end ?? 0,
      w.hafs_ayah_id,
      w.hafs_ayah,
      w.hafs_from ?? -1,
      w.hafs_to ?? -1,
      w.kind ? KIND[w.kind] : 0,
      w.hafs_form ?? "",
      // The mushaf opens on the first juz: no ۞ before al-Fatiha, as in the printed mushafs.
      w.division && w.pos > 0 ? DIV[w.division] : 0,
      gharibOf(w),
      similarOf(w),
    ]),
    hafs,
    gharib,
  };
}

/** The words of an ayah as ayah_words counts them (Tanzil's text, without the basmala it prefixes). */
const ayahWordsOf = (id: number) =>
  tokenize(row<{ text_uthmani: string }>("SELECT text_uthmani FROM ayahs WHERE id = ?", id)!.text_uthmani).flatMap((t) =>
    t.kind === "word" ? [t.text] : [],
  );

/** Where a riwaya's surahs and divisions start (see RiwayaNav). */
export function getRiwayaNav(riwaya: string): RiwayaNav {
  const { parts } = row<{ parts: 4 | 8 }>("SELECT parts FROM riwayat WHERE key = ?", riwaya)!;
  const pagesOf = (division: string) =>
    rows<{ page: number }>(
      `SELECT page FROM riwaya_words WHERE riwaya = ? AND division IN (${division}) ORDER BY pos`,
      riwaya,
    ).map((x) => x.page);
  return {
    riwaya,
    parts,
    ayahs: rows<{ n: number }>("SELECT max(ayah) n FROM riwaya_words WHERE riwaya = ? GROUP BY surah ORDER BY surah", riwaya).map((x) => x.n),
    surahs: rows<{ page: number }>("SELECT page FROM riwaya_lines WHERE riwaya = ? AND kind = 'surah_name' ORDER BY surah", riwaya).map((x) => x.page),
    juz: pagesOf("'juz'"),
    hizb: pagesOf("'juz', 'hizb'"),
    part: pagesOf("'juz', 'hizb', 'part'"),
  };
}

/** Where each Hafs ayah is in a riwaya (see RiwayaIndex). */
export function getRiwayaIndex(riwaya: string): RiwayaIndex {
  // The first word of each Hafs ayah, in one pass over the riwaya's words in order.
  const index: RiwayaIndex = { pages: [], ayahs: [] };
  let last = 0;
  for (const w of rows<{ id: number; page: number; ayah: number }>(
    "SELECT hafs_ayah_id id, page, ayah FROM riwaya_words WHERE riwaya = ? ORDER BY pos",
    riwaya,
  )) {
    if (w.id <= last) continue;
    if (w.id !== last + 1) throw new Error(`${riwaya}: no word on Hafs ayah ${last + 1}`);
    index.pages.push(w.page);
    index.ayahs.push(w.ayah);
    last = w.id;
  }
  return index;
}

/** A surah in another riwaya, Hafs ayah by Hafs ayah. */
export function getRiwayaData(riwaya: string, surah: number): RiwayaData {
  const ayahs = rows<{ ayah: number; words: string; ends: string; diffs: string }>(
    `SELECT a.ayah, r.words, r.ends, r.diffs FROM riwaya_ayahs r JOIN ayahs a ON a.id = r.ayah_id
     WHERE r.riwaya = ? AND a.surah = ? ORDER BY a.ayah`,
    riwaya,
    surah,
  ).map((r): RiwayaAyah => [r.ayah, JSON.parse(r.words), JSON.parse(r.ends), JSON.parse(r.diffs)]);
  return { riwaya, surah, ayahs };
}

/** The ten readers and their rawis, in order (a rawi's reader is the reader's key). */
export function getQiraatReaders() {
  return rows<{ key: string; name: string; reader: string }>("SELECT key, name, reader FROM qiraat_readers ORDER BY sort");
}

/** How many of the book's items name each reader (directly, through a rawi or a group), by kind. */
export function getQiraatStats(): Map<string, { farsh: number; other: number }> {
  const items = rows<{ readers: string; kind: string }>("SELECT readers, kind FROM qiraat_entries WHERE repeat = 0");
  const stats = new Map<string, { farsh: number; other: number }>();
  for (const { readers, kind } of items) {
    for (const k of readers.split(" ").filter(Boolean)) {
      const s = stats.get(k) ?? { farsh: 0, other: 0 };
      if (kind === "farsh") s.farsh++;
      else s.other++;
      stats.set(k, s);
    }
  }
  return stats;
}

/** The ayahs of a mushaf page with qira'at items: ayah id -> [farsh, other]. */
export function getQiraatMarksOfPage(page: number): Map<number, [farsh: number, other: number]> {
  const counts = rows<{ id: number; farsh: number; other: number }>(
    `SELECT a.id, sum(e.kind = 'farsh') farsh, sum(e.kind != 'farsh') other
     FROM ayahs a JOIN qiraat_entries e ON e.ayah_id = a.id WHERE a.page = ? GROUP BY a.id`,
    page,
  );
  return new Map(counts.map((c) => [c.id, [c.farsh, c.other]]));
}

export function getSurahData(surah: number): SurahData {
  const ayahs = getAyahsOfSurah(surah);
  const first = ayahs[0].id;
  const waqf = rows<{ ayah_id: number; word_index: number; type: string }>(
    "SELECT ayah_id, word_index, type FROM waqf_marks WHERE ayah_id BETWEEN ? AND ? ORDER BY ayah_id, word_index",
    first,
    ayahs.at(-1)!.id,
  );
  const tajweed = rows<{ ayah_id: number; rule: string; word_from: number; word_to: number }>(
    // By words (a rule twice in a word is listed once on the ayah page).
    `SELECT DISTINCT ayah_id, rule, word_from, word_to FROM tajweed_marks
     WHERE riwaya = 'hafs' AND ayah_id BETWEEN ? AND ? ORDER BY ayah_id, word_from, word_to`,
    first,
    ayahs.at(-1)!.id,
  );
  const gharib = rows<{ ayah_id: number; headword: string; meaning: string; word_from: number | null; word_to: number | null }>(
    `SELECT ayah_id, headword, meaning, word_from, word_to FROM gharib_entries
     WHERE source_id = 'asseraj' AND ayah_id BETWEEN ? AND ? ORDER BY ayah_id, seq`,
    first,
    ayahs.at(-1)!.id,
  );
  const tafsir: SurahData["tafsir"] = {};
  for (const [id, { refs }] of tafsirChunksOf(surah)) tafsir[id] = refs;
  const nuzul = getNuzulData(surah);
  const qiraat = new Map(
    rows<{ ayah: number; farsh: number; other: number }>(
      `SELECT a.ayah, sum(e.kind = 'farsh') farsh, sum(e.kind != 'farsh') other
       FROM qiraat_entries e JOIN ayahs a ON a.id = e.ayah_id WHERE a.surah = ? GROUP BY a.ayah`,
      surah,
    ).map((r) => [r.ayah, [r.farsh, r.other] as [number, number]]),
  );
  const mutashabih = mutashabihCounts(surah);
  const stops = new Map(
    rows<{ ayah: number; n: number }>(
      "SELECT a.ayah, count(*) n FROM waqf_stops s JOIN ayahs a ON a.id = s.ayah_id WHERE a.surah = ? GROUP BY a.ayah",
      surah,
    ).map((r) => [r.ayah, r.n]),
  );
  const nuzulOf = (ayah: number): AyahData["nuzul"] => {
    const counts: [number, number] = [nuzulOn(nuzul.asbab, ayah).length, nuzulOn(nuzul.naskh, ayah).length];
    return counts[0] || counts[1] ? counts : undefined;
  };
  return {
    v: DATA_FORMAT,
    surah,
    ayahs: ayahs.map((a) => ({
      text: a.text_uthmani,
      page: a.page,
      juz: a.juz,
      quarter: a.hizb_quarter,
      manzil: a.manzil,
      sajda: a.sajda,
      waqf: waqf.filter((w) => w.ayah_id === a.id).map((w) => [w.word_index, w.type]),
      tajweed: tajweed.filter((t) => t.ayah_id === a.id).map((t) => [t.rule, t.word_from, t.word_to]),
      gharib: gharib
        .filter((g) => g.ayah_id === a.id)
        .map((g) => [g.headword, g.meaning, g.word_from ?? -1, g.word_to ?? -1]),
      nuzul: nuzulOf(a.ayah),
      qiraat: qiraat.get(a.ayah),
      mutashabih: mutashabih.get(a.ayah),
      stops: stops.get(a.ayah),
    })),
    tafsir,
  };
}

export const getTafsirChunk = (id: string, surah: number, chunk: number): TafsirChunk | undefined => {
  const c = tafsirChunksOf(surah).get(id)?.chunks[chunk];
  return c && { passages: c };
};

/** Each tafsir's files (/data/tafsir/<book>/<surah>-<chunk>.json). */
export function getTafsirFiles(): DataManifest["tafsirs"] {
  const surahs = Array.from({ length: 114 }, (_, i) => i + 1);
  return getTafsirSources().map((t) => ({
    id: t.id,
    title: t.title,
    files: surahs.flatMap((s) => tafsirChunksOf(s).get(t.id)!.chunks.map((_, i) => tafsirFile(t.id, s, i))),
  }));
}

/** Every data file, for the offline download (/offline). Their sizes are added after the build, from the files themselves. */
export function getDataManifest(): DataManifest {
  const surahs = Array.from({ length: 114 }, (_, i) => i + 1);
  const pages = Array.from({ length: 604 }, (_, i) => i + 1);
  return {
    format: DATA_FORMAT,
    core: [
      META_FILE, ...surahs.map(surahFile), ...getNuzulSurahs().map(nuzulFile), ...surahs.map(qiraatFile), ...surahs.map(mutashabihFile),
      ...surahs.map(waqfFile),
      "/nav-index.json", "/search-index.json",
    ],
    tafsirs: getTafsirFiles(),
    // A riwaya's own mushaf (its pages, where its surahs start, where each Hafs ayah is in it, and the
    // reader's page) and its text ayah by ayah for the ayah page.
    riwayat: getReaderRiwayat().map((r) => ({
      id: r.key,
      title: `مصحف ${r.name}`,
      files: ["/riwaya/", riwayaNavFile(r.key), riwayaIndexFile(r.key), ...pages.map((p) => riwayaPageFile(r.key, p)), ...surahs.map((s) => riwayaFile(r.key, s))],
    })),
  };
}
