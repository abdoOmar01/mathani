// Builds data/quran.db from data/raw/ (Tanzil), data/qf-sync/ (Quran Foundation Content Sync) and
// pipeline/sources/ (committed sources: the غريب القرآن of «السراج», pipeline/gharib.ts; أسباب النزول
// from «الصحيح المسند», pipeline/nuzul.ts; الناسخ والمنسوخ from «نواسخ القرآن», pipeline/naskh.ts;
// القراءات from «البدور الزاهرة», pipeline/qiraat.ts; توجيه المتشابه from «البرهان», pipeline/mutashabihat.ts)
// and data/raw/riwayat/ (the text in six other
// riwayat, pipeline/riwayat.ts).
// Usage: node pipeline/build-db.ts   (set QF_ALLOW_STALE=1 to accept a sync older than 7 days locally)
import { readFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { RAW_DIR, DB_PATH, MAX_SYNC_AGE_MS, TAFSIRS, TAJWEED_RULES, WAQF_TYPES, isWordToken, splitBasmala } from "./common.ts";
import { LINES_PER_PAGE, PAGES, loadLayout } from "./layout.ts";
import { loadTajweed } from "./tajweed.ts";
import { ASSERAJ_FILE, placeEntry, type AsserajFile } from "./gharib.ts";
import { SAHIH_MUSNAD_FILE, type SahihMusnadFile } from "./nuzul.ts";
import { NAWASIKH_FILE, type NawasikhFile } from "./naskh.ts";
import { KARMANI_FILE, findSimilar, type KarmaniFile } from "./mutashabihat.ts";
import { GRADES, MANAR_FILE, type ManarFile } from "./waqf.ts";
import { BADUR_FILE, READERS, namesIn, parseRuling, readersIn, type BadurFile } from "./qiraat.ts";
import { HAFS_FILE, QUNBUL_REPO, RIWAYAT, RIWAYAT_COMMIT, RIWAYAT_REPO, alignRiwaya, alignWords, divisionsOf, layoutOf, readMushaf, readingKey } from "./riwayat.ts";
import { loadCopy, type TafsirRow } from "./qf-sync.ts";
import { SYNTHETIC_ENV } from "./fixtures.ts";
import { KNOWN_TAFSIR_GAPS, TAFSIR_JOINS, joinGaps, type PassageRange } from "./tafsir-gaps.ts";

// ---------- helpers ----------
const raw = (name: string) => readFileSync(join(RAW_DIR, name), "utf8");

function parseTanzilText(name: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of raw(name).split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const [s, a, ...rest] = line.split("|");
    out.set(`${Number(s)}:${Number(a)}`, rest.join("|").trim());
  }
  return out;
}

function tanzilCopyright(name: string): string {
  return raw(name)
    .split(/\r?\n/)
    .filter((l) => l.startsWith("#"))
    .join("\n");
}

function xmlElements(xml: string, tag: string): Record<string, string>[] {
  const re = new RegExp(`<${tag}\\s([^>]*?)\\/?>`, "g");
  const out: Record<string, string>[] = [];
  for (const m of xml.matchAll(re)) {
    const attrs: Record<string, string> = {};
    for (const a of m[1].matchAll(/(\w+)="([^"]*)"/g)) attrs[a[1]] = a[2];
    out.push(attrs);
  }
  return out;
}

// Keep only a small allowlist of tags/classes from the tafsir HTML.
const ALLOWED_TAGS = new Set(["p", "span", "br"]);
const ALLOWED_CLASSES = new Set(["qpc-hafs", "blue", "red", "brown", "green", "reference"]);
function sanitizeTafsirHtml(html: string): string {
  return html
    .replace(/<(script|style|iframe|object)[\s\S]*?<\/\1>/gi, "")
    .replace(/<(\/?)([a-zA-Z0-9]+)([^>]*)>/g, (_m, close: string, tag: string, attrs: string) => {
      const t = tag.toLowerCase();
      if (!ALLOWED_TAGS.has(t)) return "";
      if (close) return `</${t}>`;
      if (t === "br") return "<br>";
      const cls = /class="([^"]*)"/.exec(attrs)?.[1] ?? "";
      const kept = cls.split(/\s+/).filter((c) => ALLOWED_CLASSES.has(c));
      return kept.length ? `<${t} class="${kept.join(" ")}">` : `<${t}>`;
    })
    .trim();
}

// ---------- read sources ----------
const meta = raw("quran-data.xml");
const suras = xmlElements(meta, "sura");
if (suras.length !== 114) throw new Error(`expected 114 suras, got ${suras.length}`);

const uthmani = parseTanzilText("quran-uthmani.txt");
const simple = parseTanzilText("quran-simple-clean.txt");

// Global 0-based index of (surah, ayah).
const suraStart = new Map(suras.map((s) => [Number(s.index), Number(s.start)]));
const gidx = (s: number, a: number) => suraStart.get(s)! + a - 1;
const TOTAL = 6236;

/** For a list of start markers (sura, aya), return per-ayah 1-based division number. */
function divisionOf(tag: string): Int16Array {
  const marks = xmlElements(meta, tag).map((e) => gidx(Number(e.sura), Number(e.aya)));
  const arr = new Int16Array(TOTAL);
  let div = 0;
  for (let i = 0; i < TOTAL; i++) {
    while (div < marks.length && marks[div] <= i) div++;
    arr[i] = div;
  }
  return arr;
}
const juzOf = divisionOf("juz");
const quarterOf = divisionOf("quarter");
// Tanzil's pages are those of the 1405H print; the app follows the 1421H print's 15-line layout,
// whose page breaks differ by an ayah in 25 places. Both have 604 pages.
const tanzilPages = xmlElements(meta, "page").length;
if (tanzilPages !== PAGES) throw new Error(`expected ${PAGES} pages, got ${tanzilPages}`);
const layout = loadLayout();
const manzilOf = divisionOf("manzil");
const sajdaAt = new Map(
  xmlElements(meta, "sajda").map((e) => [gidx(Number(e.sura), Number(e.aya)), e.type]),
);

// ---------- create db ----------
if (existsSync(DB_PATH)) rmSync(DB_PATH);
const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = OFF;
  PRAGMA synchronous = OFF;

  CREATE TABLE sources (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,              -- quran_text | metadata | tafsir | waqf | asbab | naskh ...
    title TEXT NOT NULL,
    author TEXT,
    author_death_hijri INTEGER,
    description TEXT,
    license TEXT,
    url TEXT,
    notice TEXT,                     -- copyright notice that must be reproduced, if any
    synced_at TEXT                   -- last successful Content Sync (ISO time), for synced sources
  );

  CREATE TABLE surahs (
    id INTEGER PRIMARY KEY,
    name_ar TEXT NOT NULL,
    name_translit TEXT NOT NULL,
    name_en TEXT NOT NULL,
    revelation_type TEXT NOT NULL,   -- Meccan | Medinan
    revelation_order INTEGER NOT NULL,
    ayah_count INTEGER NOT NULL,
    rukus INTEGER NOT NULL,
    basmala TEXT                     -- the un-numbered opening basmala as written (NULL for 1 and 9)
  );

  CREATE TABLE ayahs (
    id INTEGER PRIMARY KEY,          -- 1..6236 in mushaf order
    surah INTEGER NOT NULL REFERENCES surahs(id),
    ayah INTEGER NOT NULL,
    text_uthmani TEXT NOT NULL,
    text_simple TEXT NOT NULL,
    juz INTEGER NOT NULL,
    hizb_quarter INTEGER NOT NULL,   -- 1..240 (hizb = ceil(q/4))
    page INTEGER NOT NULL,           -- Madinah mushaf page 1..604 (1421H print)
    manzil INTEGER NOT NULL,
    sajda TEXT,                      -- recommended | obligatory | NULL
    UNIQUE (surah, ayah)
  );
  CREATE INDEX ayahs_by_page ON ayahs (page);

  -- The 15 lines of each page of the Madinah mushaf (1421H print). Text lines cover a run of
  -- positions: (ayah id, word index), where word index = the ayah's word count is its end sign.
  CREATE TABLE mushaf_lines (
    page INTEGER NOT NULL,
    line INTEGER NOT NULL,           -- 1..15 (pages 1 and 2: 1..8)
    kind TEXT NOT NULL,              -- surah_name | basmala | text
    surah INTEGER NOT NULL,          -- the heading's surah, or the surah of the line's first word
    first_ayah INTEGER REFERENCES ayahs(id),
    first_word INTEGER,
    last_ayah INTEGER REFERENCES ayahs(id),
    last_word INTEGER,
    centered INTEGER NOT NULL,       -- 1: a short line set in the middle instead of justified
    PRIMARY KEY (page, line)
  );

  CREATE TABLE tafsir_entries (
    id INTEGER PRIMARY KEY,
    source_id TEXT NOT NULL REFERENCES sources(id),
    surah INTEGER NOT NULL,
    ayah_from INTEGER NOT NULL,
    ayah_to INTEGER NOT NULL,
    html TEXT NOT NULL
  );
  CREATE INDEX tafsir_lookup ON tafsir_entries (source_id, surah, ayah_from, ayah_to);

  CREATE TABLE waqf_types (
    key TEXT PRIMARY KEY,
    code TEXT NOT NULL,              -- the Unicode mark
    symbol TEXT NOT NULL,            -- how the mark is spelled out in explanations (e.g. قلى)
    name TEXT NOT NULL,
    rule TEXT NOT NULL
  );

  CREATE TABLE waqf_marks (
    ayah_id INTEGER NOT NULL REFERENCES ayahs(id),
    word_index INTEGER NOT NULL,     -- 0-based index of the word the mark follows
    type TEXT NOT NULL REFERENCES waqf_types(key),
    source_id TEXT NOT NULL REFERENCES sources(id)
  );
  CREATE INDEX waqf_by_ayah ON waqf_marks (ayah_id);

  -- الوقف والابتداء: a book's paragraphs (al-Ashmuni), and the places each rules on. One stops after
  -- word_to (as waqf_marks.word_index); word_from..word_to are the words it quotes. grades is a JSON
  -- list of his grades for the place (pipeline/waqf.ts GRADES), the one he opens with first, and empty
  -- if he only discusses it; conditional: it holds on a reading, a parsing or someone's view.
  CREATE TABLE waqf_notes (
    id INTEGER PRIMARY KEY,          -- the book's order
    source_id TEXT NOT NULL REFERENCES sources(id),
    surah INTEGER NOT NULL,
    text TEXT NOT NULL,              -- ayahs quoted in {braces}; its lines on lines of their own
    page INTEGER NOT NULL,           -- printed page (each volume counts its own)
    source_page INTEGER NOT NULL
  );
  CREATE INDEX waqf_notes_by_surah ON waqf_notes (surah);
  CREATE TABLE waqf_stops (
    note_id INTEGER NOT NULL REFERENCES waqf_notes(id),
    ayah_id INTEGER NOT NULL REFERENCES ayahs(id),
    word_from INTEGER NOT NULL,
    word_to INTEGER NOT NULL,
    grades TEXT NOT NULL,
    conditional INTEGER NOT NULL
  );
  CREATE INDEX waqf_stops_by_note ON waqf_stops (note_id);
  CREATE INDEX waqf_stops_by_ayah ON waqf_stops (ayah_id);

  CREATE TABLE tajweed_rules (
    key TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    minor INTEGER NOT NULL,          -- 1: in nearly every ayah, folded away on the ayah page
    sort INTEGER NOT NULL
  );

  -- Where each rule applies, as words of the Tanzil text. Recitation rules differ between the
  -- qira'at, so every row names its riwaya; only Hafs 'an 'Asim for now.
  CREATE TABLE tajweed_marks (
    ayah_id INTEGER NOT NULL REFERENCES ayahs(id),
    rule TEXT NOT NULL REFERENCES tajweed_rules(key),
    word_from INTEGER NOT NULL,      -- 0-based word indexes, as waqf_marks.word_index
    word_to INTEGER NOT NULL,        -- > word_from when the rule spans two words (an idgham…)
    char_from INTEGER NOT NULL,      -- the rule's letters: first character in word_from and last in
    char_to INTEGER NOT NULL,        -- word_to (UTF-16 indexes into the Tanzil word, inclusive)
    riwaya TEXT NOT NULL DEFAULT 'hafs',
    source_id TEXT NOT NULL REFERENCES sources(id)
  );
  CREATE INDEX tajweed_by_ayah ON tajweed_marks (riwaya, ayah_id);

  -- غريب القرآن: the words of an ayah a book explains, with their meaning, in the book's order.
  -- word_from..word_to: where the headword is among the ayah's Tanzil words (as waqf_marks.word_index),
  -- NULL when it could not be found (it is still listed).
  CREATE TABLE gharib_entries (
    ayah_id INTEGER NOT NULL REFERENCES ayahs(id),
    seq INTEGER NOT NULL,            -- order in the book, within the ayah
    headword TEXT NOT NULL,          -- as the book writes it (imla'i spelling, vowelled)
    meaning TEXT NOT NULL,
    word_from INTEGER,
    word_to INTEGER,
    source_id TEXT NOT NULL REFERENCES sources(id),
    PRIMARY KEY (source_id, ayah_id, seq)
  );

  -- أسباب النزول: a book's entries, each on the ayahs it gives (ayah_from..ayah_to), in the book's
  -- order. text and footnotes are JSON: the book's paragraphs (ayah quotes in {braces}) and its
  -- footnotes as [printed page, text].
  CREATE TABLE asbab_nuzul (
    id INTEGER PRIMARY KEY,
    surah INTEGER NOT NULL,
    ayah_from INTEGER NOT NULL,
    ayah_to INTEGER NOT NULL,
    seq INTEGER NOT NULL,            -- order in the book
    quote TEXT NOT NULL,             -- the ayah text the book quotes ('' when it quotes none)
    text TEXT NOT NULL,
    footnotes TEXT NOT NULL,
    source_id TEXT NOT NULL REFERENCES sources(id),
    page INTEGER NOT NULL,           -- printed page it starts on
    source_page INTEGER NOT NULL     -- the same page's number in the source's URL (sources.url/N)
  );
  CREATE INDEX asbab_by_ayah ON asbab_nuzul (surah, ayah_from, ayah_to);

  -- الناسخ والمنسوخ: a book's discussion of each ayah claimed abrogated (as asbab_nuzul) ...
  CREATE TABLE naskh_entries (
    id INTEGER PRIMARY KEY,
    surah INTEGER NOT NULL,
    ayah_from INTEGER NOT NULL,
    ayah_to INTEGER NOT NULL,
    seq INTEGER NOT NULL,
    text TEXT NOT NULL,
    footnotes TEXT NOT NULL,
    source_id TEXT NOT NULL REFERENCES sources(id),
    page INTEGER NOT NULL,
    source_page INTEGER NOT NULL
  );
  CREATE INDEX naskh_by_ayah ON naskh_entries (surah, ayah_from, ayah_to);
  -- ... and the scholar's position on the claim: an attributed opinion, not a ruling.
  CREATE TABLE naskh_opinions (
    id INTEGER PRIMARY KEY,
    entry_id INTEGER REFERENCES naskh_entries(id),
    abrogated_surah INTEGER NOT NULL,
    abrogated_ayah_from INTEGER NOT NULL,
    abrogated_ayah_to INTEGER NOT NULL,
    abrogating_ref TEXT,             -- ayahs cited as abrogating it, "9:5 9:29"; or a hadith/ijma reference
    naskh_type TEXT,                 -- hukm | tilawa | both | takhsis (by later scholars' terminology)
    scholar TEXT NOT NULL,
    position TEXT NOT NULL,          -- rejects | affirms | partial | undecided | reported (pipeline/naskh.ts VERDICTS)
    source_id TEXT NOT NULL REFERENCES sources(id),
    page_ref TEXT,
    note TEXT
  );

  -- القراءات: the ten readers and their twenty rawis (reader = the reader's own key for a reader).
  CREATE TABLE qiraat_readers (
    key TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    reader TEXT NOT NULL,
    sort INTEGER NOT NULL
  );

  -- A book's word-by-word qira'at: each item on the words it is about (word_from..word_to, as
  -- waqf_marks.word_index), with the book's text. An item on several places («في الموضعين») has a
  -- row on each (repeat = 1 for the places after the first).
  CREATE TABLE qiraat_entries (
    id INTEGER PRIMARY KEY,
    ayah_id INTEGER NOT NULL REFERENCES ayahs(id),
    seq INTEGER NOT NULL,            -- order in the book
    word_from INTEGER NOT NULL,
    word_to INTEGER NOT NULL,
    headword TEXT NOT NULL,          -- as the book quotes it
    text TEXT NOT NULL,
    kind TEXT NOT NULL,              -- farsh | usul | general (pipeline/qiraat.ts classify)
    readers TEXT NOT NULL,           -- the readers it names, "nafi hamza" (pipeline/qiraat.ts READERS)
    names TEXT NOT NULL,             -- JSON [start, end, keys][]: where the text names them
    readings TEXT,                   -- JSON [reading, rawis[], note][] (parseRuling); NULL: not split
    forms TEXT,                      -- JSON [text, riwayat[]][]: how each riwaya's text writes the words
    repeat INTEGER NOT NULL,
    source_id TEXT NOT NULL REFERENCES sources(id),
    page INTEGER NOT NULL,           -- printed page
    source_page INTEGER NOT NULL
  );
  CREATE INDEX qiraat_by_ayah ON qiraat_entries (ayah_id);

  -- The lists the book gives at the end of each quarter of a hizb (الممال, المدغم) and its remarks
  -- (فوائد), on the ayahs of that quarter (from_ayah_id..to_ayah_id). lines is JSON.
  CREATE TABLE qiraat_quarters (
    id INTEGER PRIMARY KEY,
    from_ayah_id INTEGER NOT NULL REFERENCES ayahs(id),
    to_ayah_id INTEGER NOT NULL REFERENCES ayahs(id),
    seq INTEGER NOT NULL,
    title TEXT NOT NULL,
    lines TEXT NOT NULL,
    names TEXT NOT NULL,             -- JSON, per line, as qiraat_entries.names
    source_id TEXT NOT NULL REFERENCES sources(id),
    page INTEGER NOT NULL,
    source_page INTEGER NOT NULL
  );
  CREATE INDEX qiraat_quarters_by_ayah ON qiraat_quarters (from_ayah_id, to_ayah_id);

  -- The text in other riwayat (pipeline/riwayat.ts), each in its own printed mushaf. parts: 4 when
  -- its hizbs are in quarters, 8 in eighths; basmala: its own way of writing it. reader: 1
  -- when it can be read in the app, 0 when its text is only compared with the others'.
  CREATE TABLE riwayat (
    key TEXT PRIMARY KEY,
    rawi TEXT NOT NULL REFERENCES qiraat_readers(key),
    name TEXT NOT NULL,
    short TEXT NOT NULL,
    ayah_count INTEGER NOT NULL,
    parts INTEGER NOT NULL CHECK (parts IN (4, 8)),
    basmala TEXT NOT NULL,
    reader INTEGER NOT NULL CHECK (reader IN (0, 1)),
    sort INTEGER NOT NULL
  );
  -- Every word of each riwaya, in order (pos), with the page it is printed on and its own ayah
  -- (0: al-Fatiha's unnumbered basmala; ayah_end: the number when the ayah ends on it). With where it
  -- falls in Hafs: the ayah, and the words of it it covers (hafs_from–hafs_to, as ayah_words counts
  -- them; NULL for a word Hafs does not have). hafs_form: the Hafs words in its place when it is read
  -- differently (NULL when it is read as Hafs reads it), and kind: farsh when «البدور الزاهرة» lists a
  -- difference on those words, else usul. division: a juz, hizb or part of a hizb starts on it.
  CREATE TABLE riwaya_words (
    riwaya TEXT NOT NULL REFERENCES riwayat(key),
    pos INTEGER NOT NULL,
    page INTEGER NOT NULL,
    text TEXT NOT NULL,
    surah INTEGER NOT NULL,
    ayah INTEGER NOT NULL,
    ayah_end INTEGER,
    hafs_ayah_id INTEGER NOT NULL REFERENCES ayahs(id),
    hafs_from INTEGER,
    hafs_to INTEGER,
    hafs_form TEXT,
    kind TEXT CHECK (kind IN ('farsh', 'usul')),
    division TEXT CHECK (division IN ('juz', 'hizb', 'part')),
    PRIMARY KEY (riwaya, pos)
  ) WITHOUT ROWID;
  CREATE INDEX riwaya_words_by_hafs ON riwaya_words (riwaya, hafs_ayah_id);
  CREATE INDEX riwaya_words_by_page ON riwaya_words (riwaya, page);
  -- The lines of each printed page: a surah's name, a basmala, or words (first_pos–last_pos).
  CREATE TABLE riwaya_lines (
    riwaya TEXT NOT NULL REFERENCES riwayat(key),
    page INTEGER NOT NULL,
    line INTEGER NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('surah_name', 'basmala', 'text')),
    surah INTEGER,
    first_pos INTEGER,
    last_pos INTEGER,
    PRIMARY KEY (riwaya, page, line)
  ) WITHOUT ROWID;
  -- Where each page starts: its juz, and its part of a hizb counted from the start (hizb: part / parts).
  CREATE TABLE riwaya_pages (
    riwaya TEXT NOT NULL REFERENCES riwayat(key),
    page INTEGER NOT NULL,
    juz INTEGER NOT NULL,
    part INTEGER NOT NULL,
    PRIMARY KEY (riwaya, page)
  ) WITHOUT ROWID;
  -- Each Hafs ayah as the riwaya writes it, for the ayah page: words is a JSON list (with the waqf
  -- signs); ends: [word, ayah] where an ayah of the riwaya's own count ends; diffs: [word, Hafs words,
  -- kind] for the words read differently from Hafs.
  CREATE TABLE riwaya_ayahs (
    riwaya TEXT NOT NULL REFERENCES riwayat(key),
    ayah_id INTEGER NOT NULL REFERENCES ayahs(id),
    words TEXT NOT NULL,
    ends TEXT NOT NULL,
    diffs TEXT NOT NULL,
    PRIMARY KEY (riwaya, ayah_id)
  ) WITHOUT ROWID;

  -- المتشابه اللفظي (pipeline/mutashabihat.ts), found in the text itself: two ayahs that share a
  -- span of words, exactly or nearly. diffs_a / diffs_b: JSON word indexes, in each span, of the
  -- words that differ; same: how many words match exactly.
  CREATE TABLE mutashabih_pairs (
    id INTEGER PRIMARY KEY,
    ayah_a INTEGER NOT NULL REFERENCES ayahs(id),
    from_a INTEGER NOT NULL,
    to_a INTEGER NOT NULL,
    ayah_b INTEGER NOT NULL REFERENCES ayahs(id),
    from_b INTEGER NOT NULL,
    to_b INTEGER NOT NULL,
    diffs_a TEXT NOT NULL,
    diffs_b TEXT NOT NULL,
    same INTEGER NOT NULL
  );
  CREATE INDEX mutashabih_pairs_a ON mutashabih_pairs (ayah_a);
  CREATE INDEX mutashabih_pairs_b ON mutashabih_pairs (ayah_b);

  -- A span the same word for word in three places or more (a refrain, a formula), and its places.
  CREATE TABLE mutashabih_groups (
    id INTEGER PRIMARY KEY,
    count INTEGER NOT NULL
  );
  CREATE TABLE mutashabih_group_places (
    group_id INTEGER NOT NULL REFERENCES mutashabih_groups(id),
    ayah_id INTEGER NOT NULL REFERENCES ayahs(id),
    word_from INTEGER NOT NULL,
    word_to INTEGER NOT NULL
  );
  CREATE INDEX mutashabih_group_places_by_ayah ON mutashabih_group_places (ayah_id);

  -- توجيه المتشابه: the book's items (al-Karmani), each on an ayah (NULL: on the surah as a
  -- whole), with the places its {…} quotes are, as JSON [start, end, ayah id, word from, word to]
  -- (start..end: the quote in text).
  CREATE TABLE mutashabih_notes (
    id INTEGER PRIMARY KEY,
    source_id TEXT NOT NULL REFERENCES sources(id),
    seq INTEGER NOT NULL,
    surah INTEGER NOT NULL REFERENCES surahs(id),
    ayah_id INTEGER REFERENCES ayahs(id),
    text TEXT NOT NULL,
    quotes TEXT NOT NULL,
    page INTEGER NOT NULL,
    source_page INTEGER NOT NULL
  );
  CREATE INDEX mutashabih_notes_by_ayah ON mutashabih_notes (ayah_id);
  CREATE INDEX mutashabih_notes_by_surah ON mutashabih_notes (surah);
`);

const insSource = db.prepare(
  `INSERT INTO sources (id, kind, title, author, author_death_hijri, description, license, url, notice, synced_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
);

// Load each tafsir's Content Sync copy up front and refuse stale or missing data: the Quran
// Foundation terms allow serving their content only if it was synced within the last 7 days.
const QF_ENV = process.env.QF_ENV ?? "production";
const allowStale = process.env.QF_ALLOW_STALE === "1";
const tafsirCopies = new Map<string, { rows: TafsirRow[]; syncedAt: string }>();
for (const t of TAFSIRS) {
  const { state, rows } = await loadCopy(QF_ENV, t.qfResourceId);
  if (!state?.lastSyncAt) {
    throw new Error(`No Content Sync copy of ${t.slug} (tafsirs:${t.qfResourceId}). Run: npm run data:sync`);
  }
  if (state.deleted) throw new Error(`${t.slug} (tafsirs:${t.qfResourceId}) was deleted upstream`);
  const ageMs = Date.now() - Date.parse(state.lastSyncAt);
  if (!(ageMs <= MAX_SYNC_AGE_MS)) {
    const msg = `${t.slug} was last synced ${(ageMs / 86_400_000).toFixed(1)} days ago (limit: 7). Run: npm run data:sync`;
    if (!allowStale) throw new Error(msg);
    console.warn(`warning: ${msg} (QF_ALLOW_STALE=1, do not deploy this build)`);
  }
  tafsirCopies.set(t.slug, { rows: Object.values(rows), syncedAt: state.lastSyncAt });
}

db.exec("BEGIN");
db.exec("PRAGMA defer_foreign_keys = ON");

insSource.run(
  "tanzil-uthmani", "quran_text", "Tanzil Quran Text (Uthmani)", "Tanzil Project", null,
  "نص المصحف بالرسم العثماني مع علامات الوقف", "CC BY 3.0 (verbatim only)", "https://tanzil.net",
  tanzilCopyright("quran-uthmani.txt"), null,
);
insSource.run(
  "tanzil-simple", "quran_text", "Tanzil Quran Text (Simple Clean)", "Tanzil Project", null,
  "نص إملائي مجرد من التشكيل (للبحث)", "CC BY 3.0 (verbatim only)", "https://tanzil.net",
  tanzilCopyright("quran-simple-clean.txt"), null,
);
insSource.run(
  "tanzil-metadata", "metadata", "Tanzil Quran Metadata", "Tanzil Project", null,
  "بيانات السور والأجزاء والأحزاب والسجدات", "CC BY 3.0", "https://tanzil.net/docs/quran_metadata", null, null,
);
insSource.run(
  "mushaf-layout", "layout", "Madinah Mushaf layout (1421H print)", "مجمع الملك فهد لطباعة المصحف الشريف", null,
  "توزيع الآيات على صفحات مصحف المدينة النبوية (٦٠٤ صفحات) وأسطرها (١٥ سطرًا)، كما في بيانات Quran.com",
  null, "https://quran.com", null, null,
);
insSource.run(
  "tajweed-hafs", "tajweed", "Tajweed rules (Hafs)", null, null,
  "مواضع أحكام التجويد في كل آية برواية حفص عن عاصم، كما في نص التجويد في بيانات Quran.com",
  null, "https://quran.com", null, null,
);
const asseraj = JSON.parse(readFileSync(ASSERAJ_FILE, "utf8")) as AsserajFile;
insSource.run(
  "asseraj", "gharib", asseraj.source.title, asseraj.source.author, null,
  "معاني الكلمات الغريبة في كل آية، بعبارة ميسّرة",
  `© المؤلف (${asseraj.source.edition})؛ النص من المكتبة الشاملة`, asseraj.source.url, null, null,
);
const sahihMusnad = JSON.parse(readFileSync(SAHIH_MUSNAD_FILE, "utf8")) as SahihMusnadFile;
insSource.run(
  "sahih-musnad", "asbab", sahihMusnad.source.title, sahihMusnad.source.author, 1422,
  "ما صحّ إسناده من الروايات في أسباب نزول الآيات، مع تخريجها",
  `حقوق الطبع لأصحابها (${sahihMusnad.source.edition})؛ النص من المكتبة الشاملة`, sahihMusnad.source.url, null, null,
);
const nawasikh = JSON.parse(readFileSync(NAWASIKH_FILE, "utf8")) as NawasikhFile;
insSource.run(
  "nawasikh", "naskh", nawasikh.source.title, nawasikh.source.author, 597,
  "الآيات التي ادُّعي عليها النسخ، آيةً آية: من قال بنسخها، وبماذا، وما يراه المؤلف",
  `نص المؤلف في الملك العام، وحقوق التحقيق والحواشي لأصحابها (${nawasikh.source.edition})؛ النص من المكتبة الشاملة`,
  nawasikh.source.url, null, null,
);
const badur = JSON.parse(readFileSync(BADUR_FILE, "utf8")) as BadurFile;
insSource.run(
  "badur", "qiraat", badur.source.title, badur.source.author, 1403,
  "القراءات العشر المتواترة من طريقي الشاطبية والدرة، كلمةً كلمة، مع أصول كل قارئ",
  `حقوق الطبع لأصحابها (${badur.source.edition})؛ النص من المكتبة الشاملة`, badur.source.url, null, null,
);
const karmani = JSON.parse(readFileSync(KARMANI_FILE, "utf8")) as KarmaniFile;
insSource.run(
  "karmani", "mutashabih", karmani.source.title, karmani.source.author, 505,
  "توجيه المتشابه اللفظي: لماذا جاءت الآية هنا بلفظ وهناك بلفظ آخر، من زيادة أو نقص أو تقديم أو تأخير أو إبدال",
  `نص المؤلف في الملك العام، وحقوق التحقيق لأصحابها (${karmani.source.edition})؛ النص من المكتبة الشاملة`,
  karmani.source.url, null, null,
);
const manar = JSON.parse(readFileSync(MANAR_FILE, "utf8")) as ManarFile;
insSource.run(
  "manar", "waqf", manar.source.title, manar.source.author, 1100,
  "أين يوقف في كل آية، ومرتبة الوقف (تام، كاف، حسن، جائز…) وعلّته من الإعراب والمعنى والقراءة",
  `نص المؤلف في الملك العام، وحقوق التحقيق لأصحابها (${manar.source.edition})؛ النص من المكتبة الشاملة، دون حواشي المحقق`,
  manar.source.url, null, null,
);
insSource.run(
  "mp3quran", "recitation", "تلاوات المكتبة الصوتية MP3Quran", "محمود خليل الحصري، محمود علي البنا، محمد صديق المنشاوي، عبد الباسط عبد الصمد", null,
  "المصاحف المرتلة: الحصري بروايات حفص وورش وقالون والدوري عن أبي عمرو، والبنا والمنشاوي برواية حفص، وعبد الباسط برواية ورش، مع توقيت بداية كل آية. تُشغَّل من موقع المكتبة مباشرة",
  "يتيح الموقع لكل زائر أو مطور استخدام مواده", "https://www.mp3quran.net/ar", null, null,
);
insSource.run(
  "quranicaudio", "recitation", "تلاوة عبد الباسط عبد الصمد من Quran.com", "عبد الباسط عبد الصمد", null,
  "المصحف المرتل برواية حفص، ملفًا لكل سورة، مع توقيت بداية كل آية. يُشغَّل من موقع QuranicAudio مباشرة",
  "لا تذكر واجهة البيانات ترخيصًا للتلاوة", "https://quranicaudio.com", null, null,
);
insSource.run(
  "quran-com-words", "recitation", "توقيت كلمات التلاوات من Quran.com", "Quran.com", null,
  "وقت تلاوة كل كلمة في مصاحف الحصري وعبد الباسط والمنشاوي المرتلة برواية حفص، لتمييز الكلمة حين تُتلى. وُقِّتت كلمات الحصري والمنشاوي على نسخة أخرى من التسجيل نفسه، فنُقلت إلى النسخة المشغَّلة هنا بمقارنة الصوتين",
  "لا تذكر واجهة البيانات ترخيصًا للتوقيت", "https://quran.com", null, null,
);
insSource.run(
  "everyayah", "recitation", "بسملات تلاوة عبد الباسط عبد الصمد من EveryAyah", "عبد الباسط عبد الصمد", null,
  "البسملة قبل كل سورة في المصحف المرتل برواية حفص. تُشغَّل من الموقع مباشرة",
  "لا يذكر الموقع ترخيصًا للتلاوة", "https://everyayah.com", null, null,
);
insSource.run(
  "riwayat", "riwaya", "مصاحف الروايات الرقمية", "مجمع الملك فهد لطباعة المصحف الشريف", null,
  `نصوص المجمع لروايات ${RIWAYAT.filter((r) => !r.from).map((r) => r.short).join(" و")}، كما نشرها Quran.ws مرقّمةً كلمةً كلمة بصفحاتها وأسطرها (quran-text، الإصدار ${RIWAYAT_COMMIT.slice(0, 7)})، ونص رواية قنبل من بيانات المجمع (KFGQPC Qumbul Uthmanic Data، الإصدار ٠٫٧، عن ${QUNBUL_REPO.replace("https://", "")}) على صفحات مصحف البزي وأسطره، مع خطوط المجمع لكل رواية دون تعديل`,
  "بيانات Quran.ws بترخيص CC BY 4.0؛ النص والخطوط بشروط استخدام مجمع الملك فهد (مجانًا في المواقع والبرامج)",
  RIWAYAT_REPO, null, null,
);
for (const t of TAFSIRS) {
  insSource.run(
    t.slug, "tafsir", t.title, t.author, t.authorDeathHijri, t.description,
    "Quran Foundation — Content Sync (refreshed at least every 7 days)",
    "https://quran.foundation", null, tafsirCopies.get(t.slug)!.syncedAt,
  );
}

// ayahs + waqf marks
const insAyah = db.prepare(`INSERT INTO ayahs VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
const insWaqfType = db.prepare(`INSERT INTO waqf_types VALUES (?, ?, ?, ?, ?)`);
const insWaqf = db.prepare(`INSERT INTO waqf_marks VALUES (?, ?, ?, 'tanzil-uthmani')`);
for (const w of WAQF_TYPES) insWaqfType.run(w.key, w.code, w.symbol, w.name, w.rule);
const waqfByCode = new Map<string, string>(WAQF_TYPES.map((w) => [w.code, w.key]));

// The basmala Tanzil prefixes to verse 1 is kept as the surah's heading (see splitBasmala).
const basmalaOf = new Map<number, string>();

const ayahWords = new Map<number, string[]>(); // ayah id -> its words
let id = 0;
for (const s of suras) {
  const surah = Number(s.index);
  for (let ayah = 1; ayah <= Number(s.ayas); ayah++) {
    const key = `${surah}:${ayah}`;
    const u = uthmani.get(key);
    const p = simple.get(key);
    if (u === undefined || p === undefined) throw new Error(`missing text for ${key}`);
    const [basmala, textU] = splitBasmala(u, surah, ayah);
    const [, textS] = splitBasmala(p, surah, ayah);
    if (basmala) basmalaOf.set(surah, basmala);
    const g = id++;
    const place = layout.ayahs[key];
    const words = textU.split(" ").filter((t) => t && isWordToken(t));
    if (!place || place.w.length !== words.length) {
      throw new Error(`layout of ${key} does not match its text; run: npm run data:download -- --force`);
    }
    ayahWords.set(g + 1, words);
    insAyah.run(
      g + 1, surah, ayah, textU, textS, juzOf[g], quarterOf[g], place.p, manzilOf[g],
      sajdaAt.get(g) ?? null,
    );
    // Tanzil writes each mark as its own space-separated token after the word it belongs to.
    let wordIndex = -1;
    for (const tok of textU.split(" ").filter(Boolean)) {
      const type = tok.length === 1 ? waqfByCode.get(tok) : undefined;
      if (type) {
        if (wordIndex < 0) throw new Error(`waqf mark before first word at ${key}`);
        insWaqf.run(g + 1, wordIndex, type);
      } else if (isWordToken(tok)) {
        wordIndex++;
      }
    }
  }
}
if (id !== TOTAL) throw new Error(`expected ${TOTAL} ayahs, got ${id}`);

// tajweed rules (pipeline/tajweed.ts: rule places aligned to the Tanzil words)
{
  const insRule = db.prepare(`INSERT INTO tajweed_rules VALUES (?, ?, ?, ?, ?)`);
  TAJWEED_RULES.forEach((r, i) => insRule.run(r.key, r.name, r.description, r.minor ? 1 : 0, i));
  const ins = db.prepare(
    `INSERT INTO tajweed_marks (ayah_id, rule, word_from, word_to, char_from, char_to, source_id) VALUES (?, ?, ?, ?, ?, ?, 'tajweed-hafs')`,
  );
  const tajweed = loadTajweed().ayahs;
  let places = 0;
  let ayahId = 0;
  for (const s of suras) {
    for (let ayah = 1; ayah <= Number(s.ayas); ayah++) {
      const key = `${s.index}:${ayah}`;
      const marks = tajweed[key];
      const count = ayahWords.get(++ayahId)!.length;
      if (!marks) throw new Error(`no tajweed data for ${key}; run: npm run data:download -- --force`);
      const words = ayahWords.get(ayahId)!;
      for (const [rule, from, to, charFrom, charTo] of marks) {
        if (
          !(from >= 0 && from <= to && to < count) ||
          !(charFrom >= 0 && charFrom < words[from].length && charTo >= 0 && charTo < words[to].length)
        ) {
          throw new Error(`tajweed of ${key} does not match its text; run: npm run data:download -- --force`);
        }
        ins.run(ayahId, rule, from, to, charFrom, charTo);
        places++;
      }
    }
  }
  console.log(`tajweed: ${places} rule places`);
}

// surahs (after ayahs, so the basmala text is known)
const insSurah = db.prepare(`INSERT INTO surahs VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
for (const s of suras) {
  const sid = Number(s.index);
  insSurah.run(
    sid, s.name, s.tname, s.ename, s.type, Number(s.order), Number(s.ayas), Number(s.rukus),
    basmalaOf.get(sid) ?? null,
  );
}

// mushaf lines
{
  type Pos = { ayah: number; word: number; surah: number };
  const text = new Map<string, Pos[]>(); // "page:line" -> positions in reading order
  const headings: { page: number; line: number; kind: "surah_name" | "basmala"; surah: number }[] = [];
  const at = (page: number, line: number) => {
    const k = `${page}:${line}`;
    if (!text.has(k)) text.set(k, []);
    return text.get(k)!;
  };
  const rows = db.prepare("SELECT id, surah, ayah FROM ayahs ORDER BY id").all() as { id: number; surah: number; ayah: number }[];
  for (const r of rows) {
    const place = layout.ayahs[`${r.surah}:${r.ayah}`];
    if (r.ayah === 1) {
      // A surah opens with its name, then (except 1 and 9) the basmala, on the lines just before
      // its first word; they may begin on the last line of the previous page.
      const kinds = r.surah === 1 || r.surah === 9 ? (["surah_name"] as const) : (["surah_name", "basmala"] as const);
      let page = place.p;
      let line = place.w[0] - kinds.length;
      if (line < 1) {
        page--;
        line += LINES_PER_PAGE;
      }
      for (const kind of kinds) {
        headings.push({ page, line, kind, surah: r.surah });
        if (++line > LINES_PER_PAGE) {
          page++;
          line = 1;
        }
      }
    }
    place.w.forEach((line, word) => at(place.p, line).push({ ayah: r.id, word, surah: r.surah }));
    at(place.p, place.e).push({ ayah: r.id, word: place.w.length, surah: r.surah });
  }

  // Short lines (pages 1–2, some surah endings) are centred like in print. Line length is
  // estimated in letters: a line with under 60% of the page's typical length is short.
  const letters = (p: Pos) => {
    const word = ayahWords.get(p.ayah)![p.word];
    return word === undefined ? 3 : word.replace(/[^ء-يٱ]/g, "").length + 1; // undefined: end sign
  };
  const lengthOf = new Map([...text].map(([k, ps]) => [k, ps.reduce((n, p) => n + letters(p), 0)]));

  const insLine = db.prepare(`INSERT INTO mushaf_lines VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  for (let page = 1; page <= PAGES; page++) {
    const own = [...lengthOf].filter(([k]) => k.startsWith(`${page}:`)).map(([, n]) => n).sort((a, b) => a - b);
    const typical = own[Math.floor(own.length * 0.75)];
    const count = page <= 2 ? 8 : LINES_PER_PAGE;
    for (let line = 1; line <= count; line++) {
      const ps = text.get(`${page}:${line}`);
      const hs = headings.filter((h) => h.page === page && h.line === line);
      if (ps && !hs.length) {
        const [a, b] = [ps[0], ps.at(-1)!];
        const centered = page <= 2 || lengthOf.get(`${page}:${line}`)! < typical * 0.6;
        insLine.run(page, line, "text", a.surah, a.ayah, a.word, b.ayah, b.word, centered ? 1 : 0);
      } else if (hs.length === 1 && !ps) {
        insLine.run(page, line, hs[0].kind, hs[0].surah, null, null, null, null, 1);
      } else {
        throw new Error(`mushaf page ${page} line ${line}: ${ps ? "text and a heading" : hs.length ? "two headings" : "empty"}`);
      }
    }
    for (const k of text.keys()) {
      const [p, l] = k.split(":").map(Number);
      if (p === page && l > count) throw new Error(`mushaf page ${page} has a line ${l}`);
    }
  }
  console.log(`mushaf layout: ${text.size} text lines, ${headings.length} heading lines`);
}

// tafsir: one entry per Content Sync row with text. Rows carry a verse range
// (start_verse_id..end_verse_id, mushaf-order ids = ayahs.id); rows without text belong to a
// neighbouring row's range.
const insTafsir = db.prepare(
  `INSERT INTO tafsir_entries (source_id, surah, ayah_from, ayah_to, html) VALUES (?, ?, ?, ?, ?)`,
);
const ayahById = new Map<number, { surah: number; ayah: number }>();
const idByKey = new Map<string, number>();
for (const r of db.prepare("SELECT id, surah, ayah FROM ayahs").all() as { id: number; surah: number; ayah: number }[]) {
  ayahById.set(r.id, { surah: r.surah, ayah: r.ayah });
  idByKey.set(`${r.surah}:${r.ayah}`, r.id);
}
for (const t of TAFSIRS) {
  const seen = new Set<string>();
  const passages: (PassageRange & { html: string })[] = [];
  for (const row of tafsirCopies.get(t.slug)!.rows) {
    const html = row.text ? sanitizeTafsirHtml(row.text) : "";
    if (!html) continue;
    const from = ayahById.get(row.start_verse_id);
    const to = ayahById.get(row.end_verse_id);
    if (!from || !to) throw new Error(`${t.slug} row ${row.id}: verse ids ${row.start_verse_id}..${row.end_verse_id} out of range`);
    // Cross-check the ids against the verse keys when the row has them.
    for (const [k, vid] of [[row.group_verse_key_from, row.start_verse_id], [row.group_verse_key_to, row.end_verse_id]] as const) {
      if (k && idByKey.get(k) !== vid) throw new Error(`${t.slug} row ${row.id}: ${k} is not verse id ${vid}`);
    }
    if (from.surah !== to.surah) throw new Error(`${t.slug} row ${row.id}: range crosses surahs`);
    const dedupe = `${row.start_verse_id}-${row.end_verse_id}`;
    if (seen.has(dedupe)) continue; // the same passage repeated on several rows
    seen.add(dedupe);
    passages.push({ surah: from.surah, from: from.ayah, to: to.ayah, html });
  }
  // Verses upstream left without a passage join their section's passage (pipeline/tafsir-gaps.ts).
  const { unused } = joinGaps(passages, TAFSIR_JOINS[t.slug] ?? {});
  const stale = [...unused, ...Object.keys(KNOWN_TAFSIR_GAPS[t.slug] ?? {}).filter((k) => {
    const [s, a] = k.split(":").map(Number);
    return passages.some((p) => p.surah === s && p.from <= a && a <= p.to);
  })];
  if (stale.length && QF_ENV !== SYNTHETIC_ENV) {
    console.log(`note: ${t.slug} now covers ${stale.join(" ")}: remove them from pipeline/tafsir-gaps.ts`);
  }
  let groups = 0;
  for (const p of passages) {
    if (p.to > p.from) groups++;
    insTafsir.run(t.slug, p.surah, p.from, p.to, p.html);
  }
  const { uncovered } = db
    .prepare(
      `SELECT count(*) uncovered FROM ayahs a WHERE NOT EXISTS (SELECT 1 FROM tafsir_entries e
         WHERE e.source_id = ? AND e.surah = a.surah AND a.ayah BETWEEN e.ayah_from AND e.ayah_to)`,
    )
    .get(t.slug) as { uncovered: number };
  console.log(`tafsir ${t.slug}: ${passages.length} passages, ${groups} multi-verse, ${uncovered} ayahs uncovered`);
}

// غريب القرآن (pipeline/gharib.ts): each headword located among its ayah's words.
{
  const ins = db.prepare(
    `INSERT INTO gharib_entries (ayah_id, seq, headword, meaning, word_from, word_to, source_id) VALUES (?, ?, ?, ?, ?, ?, 'asseraj')`,
  );
  const seqOf = new Map<number, number>(); // ayah id -> entries so far
  const nextFrom = new Map<number, number>(); // ayah id -> where its next headword is looked for
  let matched = 0;
  const moved: string[] = [];
  for (const [surah, ayah, headword, meaning] of asseraj.entries) {
    if (!idByKey.has(`${surah}:${ayah}`)) throw new Error(`asseraj: no ayah ${surah}:${ayah}`);
    const idOf = (a: number) => idByKey.get(`${surah}:${a}`);
    const place = placeEntry(
      ayah,
      headword,
      (a) => (idOf(a) ? ayahWords.get(idOf(a)!) : undefined),
      (a) => nextFrom.get(idOf(a) ?? 0) ?? 0,
    );
    const ayahId = idOf(place.ayah)!;
    if (place.ayah !== ayah) moved.push(`«${headword}» ${surah}:${ayah}→${place.ayah}`);
    const seq = (seqOf.get(ayahId) ?? 0) + 1;
    seqOf.set(ayahId, seq);
    if (place.at) {
      matched++;
      nextFrom.set(ayahId, place.at[1] + 1);
    }
    ins.run(ayahId, seq, headword, meaning, place.at?.[0] ?? null, place.at?.[1] ?? null);
  }
  const n = asseraj.entries.length;
  console.log(`gharib asseraj: ${n} words in ${seqOf.size} ayahs, ${matched} located in the text (${((matched / n) * 100).toFixed(1)}%)`);
  if (moved.length) console.log(`  ${moved.length} numbered one ayah off in the book, listed where they are: ${moved.slice(0, 6).join("، ")}…`);
}

// أسباب النزول and الناسخ والمنسوخ (pipeline/nuzul.ts, pipeline/naskh.ts): each entry on its ayahs.
{
  const ayahOk = (s: number, a: number) => idByKey.has(`${s}:${a}`);
  const insSabab = db.prepare(
    `INSERT INTO asbab_nuzul (surah, ayah_from, ayah_to, seq, quote, text, footnotes, source_id, page, source_page)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'sahih-musnad', ?, ?)`,
  );
  sahihMusnad.entries.forEach(([surah, from, to, quote, paragraphs, notes, page, printed], i) => {
    if (!ayahOk(surah, from) || !ayahOk(surah, to) || from > to) throw new Error(`sahih-musnad: no ayahs ${surah}:${from}-${to}`);
    insSabab.run(surah, from, to, i + 1, quote, JSON.stringify(paragraphs), JSON.stringify(notes), printed, page);
  });
  const insEntry = db.prepare(
    `INSERT INTO naskh_entries (surah, ayah_from, ayah_to, seq, text, footnotes, source_id, page, source_page)
     VALUES (?, ?, ?, ?, ?, ?, 'nawasikh', ?, ?)`,
  );
  const insOpinion = db.prepare(
    `INSERT INTO naskh_opinions (entry_id, abrogated_surah, abrogated_ayah_from, abrogated_ayah_to, abrogating_ref, scholar, position, source_id, page_ref)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'nawasikh', ?)`,
  );
  nawasikh.entries.forEach(([surah, from, to, abrogating, paragraphs, notes, page, printed, verdict], i) => {
    if (!ayahOk(surah, from) || !ayahOk(surah, to) || from > to) throw new Error(`nawasikh: no ayahs ${surah}:${from}-${to}`);
    for (const r of abrogating) {
      const [s, a] = r.split(":").map(Number);
      if (!ayahOk(s, a)) throw new Error(`nawasikh: ${surah}:${from} cites no ayah ${r}`);
    }
    const { lastInsertRowid } = insEntry.run(surah, from, to, i + 1, JSON.stringify(paragraphs), JSON.stringify(notes), printed, page);
    insOpinion.run(lastInsertRowid, surah, from, to, abrogating.join(" ") || null, nawasikh.source.author, verdict, String(printed));
  });
  const surahs = (e: { 0: number }[]) => new Set(e.map((x) => x[0])).size;
  console.log(`asbab sahih-musnad: ${sahihMusnad.entries.length} entries in ${surahs(sahihMusnad.entries)} surahs`);
  console.log(`naskh nawasikh: ${nawasikh.entries.length} ayahs claimed abrogated, in ${surahs(nawasikh.entries)} surahs`);
}

// القراءات (pipeline/qiraat.ts): the readers, then each item of «البدور الزاهرة» on its words.
{
  const insReader = db.prepare("INSERT INTO qiraat_readers (key, name, reader, sort) VALUES (?, ?, ?, ?)");
  let sort = 0;
  for (const r of READERS) {
    insReader.run(r.key, r.name, r.key, ++sort);
    for (const [key, name] of r.rawis) insReader.run(key, name, r.key, ++sort);
  }
  const ins = db.prepare(
    `INSERT INTO qiraat_entries (ayah_id, seq, word_from, word_to, headword, text, kind, readers, names, readings, repeat, source_id, page, source_page)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'badur', ?, ?)`,
  );
  const idOf = (s: number, a: number) => {
    const id = idByKey.get(`${s}:${a}`);
    if (!id) throw new Error(`badur: no ayah ${s}:${a}`);
    return id;
  };
  const kinds: Record<string, number> = {};
  let split = 0;
  badur.items.forEach(([surah, ayah, from, to, headword, text, kind, page, printed, also], i) => {
    const readers = readersIn(text).join(" ");
    const names = JSON.stringify(namesIn(text));
    // Only a word read differently splits into readings; a reader's rule (usul) is shown as written.
    const parsed = kind === "farsh" ? parseRuling(text) : null;
    if (parsed) split++;
    const readings = parsed && JSON.stringify(parsed.map((r) => [r.reading, r.rawis, r.note]));
    for (const [r, [a, f, t]] of [[0, [ayah, from, to]] as const, ...also.map((p) => [1, p] as const)]) {
      const id = idOf(surah, a);
      const n = ayahWords.get(id)!.length;
      if (f < 0 || t < f || t >= n) throw new Error(`badur: words ${f}-${t} not in ${surah}:${a} («${headword}»)`);
      ins.run(id, i + 1, f, t, headword, text, kind, readers, names, readings, r, printed, page);
    }
    kinds[kind] = (kinds[kind] ?? 0) + 1;
  });
  const insQuarter = db.prepare(
    `INSERT INTO qiraat_quarters (from_ayah_id, to_ayah_id, seq, title, lines, names, source_id, page, source_page)
     VALUES (?, ?, ?, ?, ?, ?, 'badur', ?, ?)`,
  );
  badur.quarters.forEach(([fs, fa, ts, ta, title, lines, page, printed], i) => {
    const [from, to] = [idOf(fs, fa), idOf(ts, ta)];
    if (to < from) throw new Error(`badur: quarter ${fs}:${fa}-${ts}:${ta} runs backwards`);
    insQuarter.run(from, to, i + 1, title, JSON.stringify(lines), JSON.stringify(lines.map((l) => namesIn(l))), printed, page);
  });
  const surahs = new Set(badur.items.map((x) => x[0])).size;
  console.log(
    `qiraat badur: ${badur.items.length} items (${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(", ")}) in ${surahs} surahs, ${badur.quarters.length} quarter notes; ${split} of ${kinds.farsh} farsh rulings split into readings`,
  );
}

// ---------- other riwayat ----------
{
  const hafs = readMushaf(HAFS_FILE.key);
  // Hafs's mushaf file splits the ayahs into the same words as ayah_words, but for one: it writes
  // «لَّوۡمَا» (15:7) as one word, Tanzil as two.
  const tanzilWords = (s: number, a: number, k: number): [number, number] =>
    s === 15 && a === 7 ? (k === 0 ? [0, 1] : [k + 1, k + 1]) : [k, k];
  const farsh = new Map<number, [number, number][]>(); // ayah id -> the words of its farsh items
  for (const r of db.prepare("SELECT ayah_id, word_from, word_to FROM qiraat_entries WHERE kind = 'farsh'").all() as { ayah_id: number; word_from: number; word_to: number }[]) {
    farsh.set(r.ayah_id, [...(farsh.get(r.ayah_id) ?? []), [r.word_from, r.word_to]]);
  }
  const insRiwaya = db.prepare("INSERT INTO riwayat (key, rawi, name, short, ayah_count, parts, basmala, reader, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
  const insWord = db.prepare(
    `INSERT INTO riwaya_words (riwaya, pos, page, text, surah, ayah, ayah_end, hafs_ayah_id, hafs_from, hafs_to, hafs_form, kind, division)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insLine = db.prepare("INSERT INTO riwaya_lines (riwaya, page, line, kind, surah, first_pos, last_pos) VALUES (?, ?, ?, ?, ?, ?, ?)");
  const insPage = db.prepare("INSERT INTO riwaya_pages (riwaya, page, juz, part) VALUES (?, ?, ?, ?)");
  const insRiwayaAyah = db.prepare("INSERT INTO riwaya_ayahs (riwaya, ayah_id, words, ends, diffs) VALUES (?, ?, ?, ?, ?)");
  const counts: string[] = [];
  RIWAYAT.forEach((r, i) => {
    const m = readMushaf(r.key);
    const words = alignWords(hafs, m);
    const pages = layoutOf(m);
    const div = divisionsOf(m, hafs);
    const basmala = words.slice(0, 4).map((w) => w.text).join(" ");
    insRiwaya.run(r.key, r.rawi, r.name, r.short, m.ayah_starts.length, div.parts, basmala, r.compared ? 0 : 1, i + 1);
    const divisionAt = new Map<number, string>();
    for (const p of div.part) divisionAt.set(p, "part");
    for (const p of div.hizb) divisionAt.set(p, "hizb");
    for (const p of div.juz) divisionAt.set(p, "juz");
    const kinds = { farsh: 0, usul: 0 };
    const pageOf: number[] = [];
    pages.forEach((lines, pi) => {
      lines.forEach((l, li) => {
        if (l.kind === "text") {
          for (let p = l.first; p <= l.last; p++) pageOf[p] = pi + 1;
          insLine.run(r.key, pi + 1, li + 1, l.kind, null, l.first, l.last);
        } else insLine.run(r.key, pi + 1, li + 1, l.kind, l.surah, null, null);
      });
      const first = (lines.find((l) => l.kind === "text") as { first: number }).first;
      const count = (starts: number[]) => starts.filter((p) => p <= first).length;
      insPage.run(r.key, pi + 1, count(div.juz), count(div.part));
    });
    const diffKinds: (string | null)[] = [];
    words.forEach((w, p) => {
      const id = idByKey.get(`${w.surah}:${w.hafsAyah}`);
      if (!id) throw new Error(`riwayat: ${r.key} has a word on ${w.surah}:${w.hafsAyah}, not an ayah`);
      const [from, to] = w.hafsFrom < 0 ? [null, null] : [tanzilWords(w.surah, w.hafsAyah, w.hafsFrom)[0], tanzilWords(w.surah, w.hafsAyah, w.hafsTo)[1]];
      let kind: "farsh" | "usul" | null = null;
      if (w.hafs !== null) {
        kind = from === null || (farsh.get(id) ?? []).some(([a, b]) => a <= to! && from <= b) ? "farsh" : "usul";
        kinds[kind]++;
      }
      diffKinds.push(kind);
      insWord.run(r.key, p, pageOf[p], w.text, w.surah, w.ayah, w.end || null, id, from, to, w.hafs, kind, divisionAt.get(p) ?? null);
    });
    let p = 0;
    for (const a of alignRiwaya(hafs, m, words)) {
      const id = idByKey.get(`${a.surah}:${a.ayah}`)!;
      const diffs = a.diffs.map(([w, form]) => [w, form, diffKinds[p + w]]);
      insRiwayaAyah.run(r.key, id, JSON.stringify(a.words), JSON.stringify(a.ends), JSON.stringify(diffs));
      p += a.words.length;
    }
    counts.push(`${r.key} ${m.ayah_starts.length} ayahs, ${kinds.farsh} farsh and ${kinds.usul} usul words`);
  });
  console.log(`riwayat: ${counts.join("; ")}`);

  // Without statistics SQLite reads all of a riwaya's words, by the table's primary key, for each query
  // below (90 s in all) and for each page of the site (src/lib/db.ts), rather than use the indexes.
  db.exec("ANALYZE");

  // How each riwaya's text writes the words of a farsh item, grouped: Hafs (as ayah_words writes
  // them) with every riwaya that reads them as Hafs does, then each other reading (by readingKey, so
  // that two fonts' spellings of one reading are one group), in the first riwaya's spelling.
  const wordsOf = db.prepare(
    `SELECT pos, text, kind FROM riwaya_words WHERE riwaya = ? AND hafs_ayah_id = ? AND hafs_from <= ? AND hafs_to >= ? ORDER BY pos`,
  );
  const wordAt = db.prepare(`SELECT text FROM riwaya_words WHERE riwaya = ? AND pos = ?`);
  const setForms = db.prepare("UPDATE qiraat_entries SET forms = ? WHERE id = ?");
  let withForms = 0;
  for (const e of db.prepare("SELECT id, ayah_id, word_from, word_to FROM qiraat_entries WHERE kind = 'farsh'").all() as { id: number; ayah_id: number; word_from: number; word_to: number }[]) {
    const hafsText = ayahWords.get(e.ayah_id)!.slice(e.word_from, e.word_to + 1).join(" ");
    const groups: [text: string, riwayat: string[], key: string][] = [[hafsText, ["hafs"], ""]];
    for (const r of RIWAYAT) {
      const ws = wordsOf.all(r.key, e.ayah_id, e.word_to, e.word_from) as { pos: number; text: string; kind: string | null }[];
      if (!ws.length) continue;
      if (ws.every((w) => w.kind === null)) {
        groups[0][1].push(r.key);
        continue;
      }
      const text = ws.map((w) => w.text).join(" ");
      // (With the word before each, as alignWords compares them: al-Bazzi's «أَن تَّوَلَّوۡهُمُۥ» is not Qunbul's.)
      const before = (wordAt.get(r.key, ws[0].pos - 1) as { text: string } | undefined)?.text;
      const key = ws.map((w, i) => readingKey(w.text, i ? ws[i - 1].text : before)).join(" ");
      const g = groups.find((x) => x[2] === key);
      if (g) g[1].push(r.key);
      else groups.push([text, [r.key], key]);
    }
    if (groups.length > 1) withForms++;
    setForms.run(JSON.stringify(groups.map(([t, rs]) => [t, rs])), e.id);
  }
  console.log(`qiraat forms: ${withForms} farsh items read differently in some riwaya text`);
}

// ---------- المتشابه اللفظي ----------
{
  const ayahList = (db.prepare("SELECT id, surah, ayah FROM ayahs ORDER BY id").all() as { id: number; surah: number; ayah: number }[]).map(
    (a) => ({ surah: a.surah, ayah: a.ayah, words: ayahWords.get(a.id)! }),
  );
  // findSimilar numbers the ayahs from 0 in order: the ayah id is one more.
  const { pairs, groups } = findSimilar(ayahList);
  const insPair = db.prepare(`INSERT INTO mutashabih_pairs (ayah_a, from_a, to_a, ayah_b, from_b, to_b, diffs_a, diffs_b, same) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  for (const p of pairs) insPair.run(p.x + 1, p.a[0], p.a[1], p.y + 1, p.b[0], p.b[1], JSON.stringify(p.diffA), JSON.stringify(p.diffB), p.same);
  const insGroup = db.prepare(`INSERT INTO mutashabih_groups (id, count) VALUES (?, ?)`);
  const insGroupPlace = db.prepare(`INSERT INTO mutashabih_group_places VALUES (?, ?, ?, ?)`);
  groups.forEach((g, i) => {
    insGroup.run(i + 1, g.places.length);
    for (const [x, from, to] of g.places) insGroupPlace.run(i + 1, x + 1, from, to);
  });

  const ayahId = db.prepare("SELECT id FROM ayahs WHERE surah = ? AND ayah = ?");
  const idOf = (s: number, a: number) => {
    const row = ayahId.get(s, a) as { id: number } | undefined;
    if (!row) throw new Error(`karmani: no ayah ${s}:${a}`);
    return row.id;
  };
  const insNote = db.prepare(
    `INSERT INTO mutashabih_notes (source_id, seq, surah, ayah_id, text, quotes, page, source_page) VALUES ('karmani', ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const [seq, surah, ayah, page, printed, text, quotes] of karmani.items) {
    const placed = quotes.map(([start, end, s, a, from, to]) => {
      const id = idOf(s, a);
      if (from < 0 || to < from || to >= ayahWords.get(id)!.length) throw new Error(`karmani ${seq}: words ${from}-${to} not in ${s}:${a}`);
      if (text[start] !== "{" || text[end - 1] !== "}") throw new Error(`karmani ${seq}: no quote at ${start}-${end}`);
      return [start, end, id, from, to];
    });
    insNote.run(seq, surah, ayah === null ? null : idOf(surah, ayah), text, JSON.stringify(placed), printed, page);
  }
  const withDiffs = pairs.filter((p) => p.diffA.length || p.diffB.length).length;
  console.log(
    `mutashabihat: ${pairs.length} pairs of places (${withDiffs} with differences), ${groups.length} repeated spans; karmani: ${karmani.items.length} notes`,
  );
}

// ---------- الوقف والابتداء ----------
{
  const ids = new Map((db.prepare("SELECT id, surah, ayah FROM ayahs").all() as { id: number; surah: number; ayah: number }[]).map((a) => [`${a.surah}:${a.ayah}`, a.id]));
  const insNote = db.prepare(`INSERT INTO waqf_notes (id, source_id, surah, text, page, source_page) VALUES (?, 'manar', ?, ?, ?, ?)`);
  const insStop = db.prepare(`INSERT INTO waqf_stops VALUES (?, ?, ?, ?, ?, ?)`);
  let stops = 0;
  manar.entries.forEach(([surah, places, text, page, printed], i) => {
    insNote.run(i + 1, surah, text, printed, page);
    for (const [ayah, from, to, grades, conditional] of places) {
      const id = ids.get(`${surah}:${ayah}`);
      if (!id || from < 0 || to < from || to >= ayahWords.get(id)!.length) throw new Error(`manar ${page}: words ${from}-${to} not in ${surah}:${ayah}`);
      const unknown = grades.find((g) => !GRADES.includes(g));
      if (unknown) throw new Error(`manar ${page}: unknown grade «${unknown}» at ${surah}:${ayah}`);
      insStop.run(i + 1, id, from, to, JSON.stringify(grades), conditional);
      stops++;
    }
  });
  console.log(`waqf: ${manar.entries.length} paragraphs of «${manar.source.title}» on ${stops} places`);
}

db.exec("ANALYZE"); // again, for the tables filled since: kept in the file, for the site's build
db.exec("COMMIT");
db.exec("VACUUM");
db.close();
console.log(`built ${DB_PATH}`);
