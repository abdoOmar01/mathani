import "server-only";
import { DatabaseSync, type StatementSync } from "node:sqlite";
import { join } from "node:path";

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

export interface TafsirEntry {
  source_id: string;
  title: string;
  author: string;
  ayah_from: number;
  ayah_to: number;
  html: string;
}

export interface WaqfType {
  key: string;
  code: string;
  symbol: string;
  name: string;
  rule: string;
}

export interface WaqfMark {
  word_index: number;
  type: string;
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

/** Where a tajweed rule applies in an ayah: words word_from..word_to (more than one: an idgham…). */
export interface TajweedMark {
  rule: string;
  word_from: number;
  word_to: number;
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

export const getAyah = (surah: number, ayah: number) =>
  row<Ayah>("SELECT * FROM ayahs WHERE surah = ? AND ayah = ?", surah, ayah);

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

/**
 * One passage per tafsir for an ayah. Upstream passages occasionally overlap; the narrowest
 * one that contains the ayah is the most specific, so that is the one shown.
 */
export function getTafsirsForAyah(surah: number, ayah: number) {
  const found = rows<TafsirEntry>(
    `SELECT e.source_id, s.title, s.author, e.ayah_from, e.ayah_to, e.html
     FROM tafsir_entries e JOIN sources s ON s.id = e.source_id
     WHERE e.surah = ? AND ? BETWEEN e.ayah_from AND e.ayah_to
     ORDER BY s.rowid, e.ayah_to - e.ayah_from, e.ayah_from`,
    surah,
    ayah,
  );
  return found.filter((e, i) => i === 0 || found[i - 1].source_id !== e.source_id);
}

export const getWaqfTypes = () => rows<WaqfType>("SELECT * FROM waqf_types");

export const getWaqfMarks = (ayahId: number) =>
  rows<WaqfMark>(
    "SELECT word_index, type FROM waqf_marks WHERE ayah_id = ? ORDER BY word_index",
    ayahId,
  );

export const getTajweedRules = () => rows<TajweedRule>("SELECT key, name, description, minor FROM tajweed_rules ORDER BY sort");

/** The tajweed rules of an ayah, in reading order (riwayat Hafs; the only one so far). */
export const getTajweedMarks = (ayahId: number, riwaya = "hafs") =>
  rows<TajweedMark>(
    "SELECT rule, word_from, word_to FROM tajweed_marks WHERE riwaya = ? AND ayah_id = ? ORDER BY word_from, word_to",
    riwaya,
    ayahId,
  );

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
