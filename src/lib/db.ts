import "server-only";
import { DatabaseSync, type StatementSync } from "node:sqlite";
import { join } from "node:path";
import {
  chunkPassages,
  surahFile,
  tafsirFile,
  type DataManifest,
  type DataMeta,
  type Passage,
  type SurahData,
  type TafsirChunk,
} from "@/lib/ayah-data";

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
  };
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
  return {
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
    })),
    tafsir,
  };
}

export const getTafsirChunk = (id: string, surah: number, chunk: number): TafsirChunk | undefined => {
  const c = tafsirChunksOf(surah).get(id)?.chunks[chunk];
  return c && { passages: c };
};

/** Every data file, for the offline download (/offline). Sizes are of the JSON as served. */
export function getDataManifest(): DataManifest {
  const size = (x: unknown) => Buffer.byteLength(JSON.stringify(x));
  const surahs = Array.from({ length: 114 }, (_, i) => i + 1);
  const core = ["/data/meta.json", ...surahs.map(surahFile), "/nav-index.json", "/search-index.json"];
  const coreBytes =
    size(getDataMeta()) + surahs.reduce((n, s) => n + size(getSurahData(s)), 0) + size(getNavIndex()) + size(getSearchIndex());
  return {
    core,
    coreBytes,
    tafsirs: getTafsirSources().map((t) => {
      const files: string[] = [];
      let bytes = 0;
      for (const s of surahs) {
        tafsirChunksOf(s)
          .get(t.id)!
          .chunks.forEach((c, i) => {
            files.push(tafsirFile(t.id, s, i));
            bytes += size({ passages: c });
          });
      }
      return { id: t.id, title: t.title, files, bytes };
    }),
  };
}
