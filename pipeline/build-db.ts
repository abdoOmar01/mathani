// Builds data/quran.db from data/raw/ (Tanzil) and data/qf-sync/ (Quran Foundation Content Sync).
// Usage: node pipeline/build-db.ts   (set QF_ALLOW_STALE=1 to accept a sync older than 7 days locally)
import { readFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { RAW_DIR, DB_PATH, MAX_SYNC_AGE_MS, TAFSIRS, WAQF_TYPES } from "./common.ts";
import { loadCopy, type TafsirRow } from "./qf-sync.ts";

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
const pageOf = divisionOf("page");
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
    page INTEGER NOT NULL,           -- Madinah mushaf page 1..604
    manzil INTEGER NOT NULL,
    sajda TEXT,                      -- recommended | obligatory | NULL
    UNIQUE (surah, ayah)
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

  -- Phase 2/3 (empty for now). Every row records its source and is an attributed opinion.
  CREATE TABLE asbab_nuzul (
    id INTEGER PRIMARY KEY,
    surah INTEGER NOT NULL,
    ayah_from INTEGER NOT NULL,
    ayah_to INTEGER NOT NULL,
    narration TEXT NOT NULL,
    grading TEXT,
    source_id TEXT NOT NULL REFERENCES sources(id),
    page_ref TEXT
  );
  CREATE TABLE naskh_opinions (
    id INTEGER PRIMARY KEY,
    abrogated_surah INTEGER NOT NULL,
    abrogated_ayah_from INTEGER NOT NULL,
    abrogated_ayah_to INTEGER NOT NULL,
    abrogating_ref TEXT,             -- "2:234", or a hadith/ijma reference
    naskh_type TEXT,                 -- hukm | tilawa | both | takhsis (by later scholars' terminology)
    scholar TEXT NOT NULL,
    position TEXT NOT NULL,          -- affirms | rejects
    source_id TEXT NOT NULL REFERENCES sources(id),
    page_ref TEXT,
    note TEXT
  );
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
  "بيانات السور والأجزاء والأحزاب والصفحات والسجدات", "CC BY 3.0", "https://tanzil.net/docs/quran_metadata", null, null,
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

// Tanzil prefixes the basmala to verse 1 of every surah except 1 and 9 (with small per-surah
// differences, e.g. a shadda on the ba in 95 and 97). A printed mushaf shows it as an un-numbered
// heading, so we keep its exact text in surahs.basmala and store the verse text without it.
const stripMarks = (t: string) =>
  t.replace(/[ً-ٰٟۖ-ۭـ]/g, "").replace(/ٱ/g, "ا");
function splitBasmala(text: string, surah: number, ayah: number): [string | null, string] {
  if (surah === 1 || surah === 9 || ayah !== 1) return [null, text];
  const words = text.split(" ");
  const basmala = words.slice(0, 4).join(" ");
  if (stripMarks(basmala) !== "بسم الله الرحمن الرحيم") throw new Error(`no basmala prefix at ${surah}:1`);
  return [basmala, words.slice(4).join(" ")];
}
const basmalaOf = new Map<number, string>();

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
    insAyah.run(
      g + 1, surah, ayah, textU, textS, juzOf[g], quarterOf[g], pageOf[g], manzilOf[g],
      sajdaAt.get(g) ?? null,
    );
    // Tanzil writes each mark as its own space-separated token after the word it belongs to.
    let wordIndex = -1;
    for (const tok of textU.split(" ").filter(Boolean)) {
      const type = tok.length === 1 ? waqfByCode.get(tok) : undefined;
      if (type) {
        if (wordIndex < 0) throw new Error(`waqf mark before first word at ${key}`);
        insWaqf.run(g + 1, wordIndex, type);
      } else if (tok.length > 1 || !/[ۖ-ۭ]/.test(tok)) {
        wordIndex++;
      }
    }
  }
}
if (id !== TOTAL) throw new Error(`expected ${TOTAL} ayahs, got ${id}`);

// surahs (after ayahs, so the basmala text is known)
const insSurah = db.prepare(`INSERT INTO surahs VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
for (const s of suras) {
  const sid = Number(s.index);
  insSurah.run(
    sid, s.name, s.tname, s.ename, s.type, Number(s.order), Number(s.ayas), Number(s.rukus),
    basmalaOf.get(sid) ?? null,
  );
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
  let groups = 0;
  const seen = new Set<string>();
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
    if (to.ayah > from.ayah) groups++;
    insTafsir.run(t.slug, from.surah, from.ayah, to.ayah, html);
  }
  console.log(`tafsir ${t.slug}: ${seen.size} passages, ${groups} multi-verse`);
}

db.exec("COMMIT");
db.exec("VACUUM");
db.close();
console.log(`built ${DB_PATH}`);
