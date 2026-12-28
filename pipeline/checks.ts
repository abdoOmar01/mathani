// Sanity checks for data/quran.db. Usage: node pipeline/checks.ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DB_PATH, TAFSIRS, TAJWEED_RULES } from "./common.ts";

import { WORDS_DIR } from "./recitation-words.ts";
import { RECITATIONS_DIR } from "./recitations.ts";
import { isWordToken } from "./common.ts";
import { auditMutashabihat } from "./mutashabihat-audit.ts";
import { auditQiraat, staleExplanations } from "./qiraat-audit.ts";
import { RECORDINGS, type RecitationTimes, type WordTimes } from "../src/lib/reciters.ts";
import { KNOWN_TAFSIR_GAPS } from "./tafsir-gaps.ts";

const db = new DatabaseSync(DB_PATH, { readOnly: true });
const one = (sql: string, ...p: (string | number)[]) =>
  db.prepare(sql).get(...p) as Record<string, number | string | null>;
const all = (sql: string, ...p: (string | number)[]) =>
  db.prepare(sql).all(...p) as Record<string, number | string | null>[];

let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
}

check("114 surahs", one("SELECT count(*) n FROM surahs").n === 114);
check("6236 ayahs", one("SELECT count(*) n FROM ayahs").n === 6236);

const badCounts = all(`
  SELECT s.id, s.ayah_count, count(a.id) n FROM surahs s JOIN ayahs a ON a.surah = s.id
  GROUP BY s.id HAVING n != s.ayah_count OR max(a.ayah) != s.ayah_count`);
check("ayah counts match metadata", badCounts.length === 0, JSON.stringify(badCounts));

check("30 juz", one("SELECT count(DISTINCT juz) n, min(juz) lo, max(juz) hi FROM ayahs").n === 30);
check("240 hizb quarters", one("SELECT count(DISTINCT hizb_quarter) n FROM ayahs").n === 240);
check("604 pages", one("SELECT count(DISTINCT page) n FROM ayahs").n === 604);
check("15 sajdas", one("SELECT count(*) n FROM ayahs WHERE sajda IS NOT NULL").n === 15);
check(
  "basmala on 112 surahs (not 1, 9)",
  one("SELECT count(*) n FROM surahs WHERE basmala IS NOT NULL").n === 112 &&
    one("SELECT count(*) n FROM surahs WHERE id IN (1, 9) AND basmala IS NOT NULL").n === 0,
);
check(
  "2:255 is in juz 3",
  one("SELECT juz FROM ayahs WHERE surah = 2 AND ayah = 255").juz === 3,
);

// Tafsir coverage. Quran Foundation's data has a few gaps (ayahs no passage covers) and
// overlaps (passages whose ranges intersect). The reader copes with both: an uncovered ayah
// just lacks that tafsir's tab, and an overlap shows the narrowest passage. So small gaps are
// warnings; only coverage that points to a broken sync (a tenth of the Quran missing) fails.
const MAX_UNCOVERED_SHARE = 0.1;
const totalAyahs = Number(one("SELECT count(*) n FROM ayahs").n);
const keys = (rows: Record<string, number | string | null>[]) =>
  rows.map((r) => `${r.surah}:${r.ayah}`);
for (const t of TAFSIRS) {
  const coverage = all(
    `SELECT a.surah, a.ayah, (SELECT count(*) FROM tafsir_entries e WHERE e.source_id = ?
       AND e.surah = a.surah AND a.ayah BETWEEN e.ayah_from AND e.ayah_to) n
     FROM ayahs a ORDER BY a.id`,
    t.slug,
  );
  const uncovered = coverage.filter((r) => r.n === 0);
  const overlapping = coverage.filter((r) => Number(r.n) > 1);
  const widest = one(
    "SELECT max(ayah_to - ayah_from + 1) n FROM tafsir_entries WHERE source_id = ?",
    t.slug,
  ).n;
  const missingSurahs = all(
    `SELECT s.id FROM surahs s WHERE NOT EXISTS
       (SELECT 1 FROM tafsir_entries e WHERE e.source_id = ? AND e.surah = s.id)`,
    t.slug,
  ).map((r) => r.id);
  const sample = (k: string[]) => k.slice(0, 12).join(" ") + (k.length > 12 ? " …" : "");
  check(
    `tafsir ${t.slug} covers the Quran`,
    uncovered.length <= totalAyahs * MAX_UNCOVERED_SHARE,
    `${totalAyahs - uncovered.length}/${totalAyahs} ayahs covered, widest passage ${widest} ayahs`,
  );
  // Gaps pipeline/tafsir-gaps.ts lists as lost upstream are notes; any other gap is new.
  const known = KNOWN_TAFSIR_GAPS[t.slug] ?? {};
  const [knownGaps, newGaps] = [keys(uncovered).filter((k) => k in known), keys(uncovered).filter((k) => !(k in known))];
  for (const k of knownGaps) console.log(`      note: ${k} has no ${t.slug} passage, a known upstream gap: ${known[k]}`);
  if (newGaps.length) console.log(`      warning: ${newGaps.length} ayahs without ${t.slug}: ${sample(newGaps)}`);
  if (missingSurahs.length) console.log(`      warning: surahs without ${t.slug}: ${missingSurahs.join(" ")}`);
  if (overlapping.length) console.log(`      note: ${overlapping.length} ayahs in more than one ${t.slug} passage (the narrowest is shown): ${sample(keys(overlapping))}`);
}

// Waqf marks
const counts = Object.fromEntries(
  all("SELECT type, count(*) n FROM waqf_marks GROUP BY type").map((r) => [r.type, r.n]),
);
console.log("      waqf mark counts:", JSON.stringify(counts));
for (const key of ["lazim", "awla_waqf", "jaiz", "awla_wasl", "mamnu", "muanaqa"]) {
  check(`waqf type ${key} present`, Number(counts[key] ?? 0) > 0);
}
check("mu'anaqa marks come in pairs", Number(counts.muanaqa) % 2 === 0);
const baqarah2 = all(
  `SELECT w.word_index, w.type FROM waqf_marks w JOIN ayahs a ON a.id = w.ayah_id
   WHERE a.surah = 2 AND a.ayah = 2 ORDER BY w.word_index`,
);
check(
  "2:2 has the mu'anaqa pair around «فيه» (after words 3 and 4)",
  JSON.stringify(baqarah2.map((r) => [r.word_index, r.type])) ===
    JSON.stringify([[3, "muanaqa"], [4, "muanaqa"]]),
  JSON.stringify(baqarah2),
);
const badIndex = one(`
  SELECT count(*) n FROM waqf_marks w JOIN ayahs a ON a.id = w.ayah_id
  WHERE w.word_index < 0`);
check("waqf word indexes are valid", badIndex.n === 0);

// Mushaf layout (Madinah, 1421H print): 15 lines a page, 8 on the first two.
const lineCounts = all("SELECT page, count(*) n, min(line) lo, max(line) hi FROM mushaf_lines GROUP BY page");
check(
  "mushaf: 604 pages of 15 lines (pages 1–2: 8)",
  lineCounts.length === 604 &&
    lineCounts.every((r) => (Number(r.page) <= 2 ? r.n === 8 && r.hi === 8 : r.n === 15 && r.hi === 15) && r.lo === 1),
  JSON.stringify(lineCounts.filter((r) => r.n !== (Number(r.page) <= 2 ? 8 : 15)).slice(0, 5)),
);
check(
  "mushaf: 114 surah names and 112 basmalas",
  one("SELECT count(*) n FROM mushaf_lines WHERE kind = 'surah_name'").n === 114 &&
    one("SELECT count(*) n FROM mushaf_lines WHERE kind = 'basmala'").n === 112,
);
check(
  "mushaf: every ayah's page matches its lines",
  one(`SELECT count(*) n FROM mushaf_lines l JOIN ayahs a ON a.id IN (l.first_ayah, l.last_ayah)
       WHERE a.page != l.page`).n === 0,
);
{
  // Walking the text lines in order must visit every word and end-of-ayah sign once, in order,
  // and each surah must open with its name (and basmala) right before its first word.
  const ayahs = all("SELECT id, surah, ayah, text_uthmani FROM ayahs ORDER BY id");
  const wordCount = ayahs.map((a) => String(a.text_uthmani).split(" ").filter((t) => t && isWordToken(t)).length);
  let ayah = 0; // index into ayahs
  let word = 0; // next position expected (word index; = wordCount for the end sign)
  let pendingHeading: string[] = [];
  let problem = "";
  for (const l of all("SELECT * FROM mushaf_lines ORDER BY page, line")) {
    const where = `page ${l.page} line ${l.line}`;
    if (l.kind !== "text") {
      pendingHeading.push(`${l.kind}:${l.surah}`);
      continue;
    }
    if (l.first_ayah !== ayahs[ayah]?.id || l.first_word !== word) {
      problem ||= `${where} starts at ${l.first_ayah}/${l.first_word}, expected ${ayahs[ayah]?.id}/${word}`;
      break;
    }
    while (ayah < ayahs.length) {
      const a = ayahs[ayah];
      if (word === 0 && a.ayah === 1) {
        const s = Number(a.surah);
        const want = s === 1 || s === 9 ? [`surah_name:${s}`] : [`surah_name:${s}`, `basmala:${s}`];
        if (pendingHeading.join() !== want.join()) problem ||= `${where}: surah ${s} opens after [${pendingHeading}]`;
        pendingHeading = [];
      } else if (pendingHeading.length) {
        problem ||= `${where}: heading [${pendingHeading}] is not followed by its surah`;
      }
      const last = a.id === l.last_ayah && word === l.last_word;
      if (word++ === wordCount[ayah]) {
        ayah++;
        word = 0;
      }
      if (last) break;
    }
  }
  if (!problem && ayah !== ayahs.length) problem = `stopped at ayah id ${ayahs[ayah]?.id}`;
  check("mushaf: lines cover every word in order, headings in place", !problem, problem);
}
const lineOf = (s: number, a: number) =>
  one(`SELECT l.page, l.line FROM mushaf_lines l JOIN ayahs a ON a.id = l.first_ayah
       WHERE a.surah = ? AND a.ayah = ? AND l.first_word = 0`, s, a);
check("mushaf: 2:6 opens page 3", JSON.stringify(lineOf(2, 6)) === JSON.stringify({ page: 3, line: 1 }));
check("mushaf: 2:255 is on page 42", one("SELECT page FROM ayahs WHERE surah = 2 AND ayah = 255").page === 42);
check(
  "mushaf: page 604 ends with 114:6",
  JSON.stringify(one("SELECT a.surah, a.ayah FROM mushaf_lines l JOIN ayahs a ON a.id = l.last_ayah WHERE l.page = 604 AND l.line = 15")) ===
    JSON.stringify({ surah: 114, ayah: 6 }),
);

// Tajweed (Hafs): every rule occurs, about 59k places, spot checks of word positions.
const tajweedTotal = Number(one("SELECT count(*) n FROM tajweed_marks WHERE riwaya = 'hafs'").n);
check("tajweed: 50k–70k rule places", tajweedTotal > 50_000 && tajweedTotal < 70_000, String(tajweedTotal));
const usedRules = all("SELECT DISTINCT rule FROM tajweed_marks").map((r) => r.rule);
check(`tajweed: all ${TAJWEED_RULES.length} rules occur`, usedRules.length === TAJWEED_RULES.length, usedRules.join(","));
const hasMark = (s: number, a: number, rule: string, from: number, to: number) =>
  Number(one(
    `SELECT count(*) n FROM tajweed_marks t JOIN ayahs a ON a.id = t.ayah_id
     WHERE a.surah = ? AND a.ayah = ? AND t.rule = ? AND t.word_from = ? AND t.word_to = ?`,
    s, a, rule, from, to,
  ).n) >= 1; // a rule can be twice in a word (الٓمٓ)
check("tajweed: 2:1 الٓمٓ has a necessary madd", hasMark(2, 1, "madda_necessary", 0, 0));
check("tajweed: 2:255 «سِنَةٌ وَلَا» is an idgham with ghunnah", hasMark(2, 255, "idgham_ghunnah", 9, 10));
check("tajweed: 13:37 «أَهْوَآءَهُم بَعْدَ» is an ikhfa shafawi", hasMark(13, 37, "ikhafa_shafawi", 6, 7));
check("tajweed: 2:13 «كَمَآ ءَامَنَ» is a munfasil madd", hasMark(2, 13, "madda_munfasil", 4, 4));
check("tajweed: 2:13 «ٱلسُّفَهَآءُ» is a muttasil madd", hasMark(2, 13, "madda_muttasil", 11, 11));

// غريب القرآن (السراج): every surah has words, nearly all located in their ayah, valid positions.
{
  const g = one(`SELECT count(*) n, count(word_from) located, count(DISTINCT ayah_id) ayahs,
                 count(DISTINCT a.surah) surahs FROM gharib_entries e JOIN ayahs a ON a.id = e.ayah_id`);
  const n = Number(g.n);
  const rate = Number(g.located) / n;
  check("gharib: 5k–10k words in all 114 surahs", n > 5000 && n < 10_000 && g.surahs === 114, JSON.stringify(g));
  check("gharib: at least 99.5% of headwords located in their ayah", rate >= 0.995, `${(rate * 100).toFixed(1)}%`);
  const unlocated = all(`SELECT a.surah || ':' || a.ayah k, e.headword FROM gharib_entries e JOIN ayahs a ON a.id = e.ayah_id
                         WHERE e.word_from IS NULL LIMIT 8`);
  if (unlocated.length) console.log(`      e.g. not located: ${unlocated.map((r) => `${r.k} «${r.headword}»`).join("، ")}`);
  const words = new Map(all("SELECT id, text_uthmani FROM ayahs").map((a) => [a.id, String(a.text_uthmani).split(" ").filter((t) => t && isWordToken(t)).length]));
  const bad = all("SELECT ayah_id, word_from, word_to FROM gharib_entries WHERE word_from IS NOT NULL").filter(
    (r) => !(Number(r.word_from) >= 0 && Number(r.word_from) <= Number(r.word_to) && Number(r.word_to) < words.get(r.ayah_id)!),
  );
  check("gharib: word positions are valid", bad.length === 0, JSON.stringify(bad.slice(0, 3)));
  const at = (s: number, a: number, head: string) =>
    one(`SELECT e.word_from f, e.word_to t FROM gharib_entries e JOIN ayahs a ON a.id = e.ayah_id
         WHERE a.surah = ? AND a.ayah = ? AND e.headword = ?`, s, a, head);
  check("gharib: 2:30 «وَيَسْفِكُ» is the ayah's word 15", JSON.stringify(at(2, 30, "وَيَسْفِكُ")) === JSON.stringify({ f: 15, t: 15 }));
}

// الوقف والابتداء («منار الهدى»): stops on real words in every surah, known grades from the printed book.
{
  const c = one("SELECT count(*) n, count(DISTINCT surah) surahs FROM waqf_notes");
  check("manar: at least 9,000 paragraphs, in all 114 surahs", Number(c.n) >= 9000 && c.surahs === 114, JSON.stringify(c));
  const words = new Map<number, number>(
    all("SELECT id, text_uthmani t FROM ayahs").map((r) => [Number(r.id), String(r.t).split(" ").filter((t) => t && isWordToken(t)).length]),
  );
  const stops = all("SELECT ayah_id a, word_from f, word_to t, grades g FROM waqf_stops");
  const bad = stops.filter((r) => Number(r.f) < 0 || Number(r.t) < Number(r.f) || Number(r.t) >= (words.get(Number(r.a)) ?? 0));
  check("manar: every stop is on words of its ayah", bad.length === 0, JSON.stringify(bad.slice(0, 3)));
  const ungraded = stops.filter((r) => r.g === "[]").length;
  check("manar: under 2.5% of the stops have no grade", ungraded < stops.length * 0.025, `${ungraded} of ${stops.length}`);
  const marks = one(`
    SELECT count(*) n, sum(EXISTS (SELECT 1 FROM waqf_stops s WHERE s.ayah_id = m.ayah_id AND s.word_to = m.word_index)) ruled
    FROM waqf_marks m`);
  check("manar: he rules on at least 90% of the mushaf's marks", Number(marks.ruled) >= Number(marks.n) * 0.9, JSON.stringify(marks));
  // The mushaf's لازم is a place one must stop at: for him too, each he has is a stop.
  const lazim = all(`
    SELECT a.surah || ':' || a.ayah k FROM waqf_marks m JOIN ayahs a ON a.id = m.ayah_id
    JOIN waqf_stops s ON s.ayah_id = m.ayah_id AND s.word_to = m.word_index
    WHERE m.type = 'lazim' AND json_extract(s.grades, '$[0]') = 'ليس بوقف'`);
  check("manar: no mushaf لازم where he says ليس بوقف", lazim.length === 0, JSON.stringify(lazim));
  const grades = (s: number, a: number, word: number) =>
    all(`SELECT w.grades g FROM waqf_stops w JOIN ayahs a ON a.id = w.ayah_id WHERE a.surah = ? AND a.ayah = ? AND w.word_to = ?`, s, a, word)
      .map((r) => String(r.g)).join(" ");
  const known: [string, string, string][] = [
    ["2:2 «لَا رَيْبَ»: tamm, or kafi by its i'rab", grades(2, 2, 3), '["تام","كاف"]'],
    ["2:2 «لَا» alone is qabih", grades(2, 2, 2), '["قبيح"]'],
    ["3:7 «إِلَّا ٱللَّهُ» is discussed, without a grade", grades(3, 7, 30), "[]"],
    ["36:52 «مِن مَّرْقَدِنَا» is tamm", grades(36, 52, 5), '["تام"]'],
    ["88:22 «بِمُصَيْطِرٍ» is found", grades(88, 22, 2) && "yes", "yes"],
    ["112:4 ends with tamm", grades(112, 4, 4), '["تام"]'],
  ];
  for (const [name, got, want] of known) check(`manar: ${name}`, got === want, got === want ? "" : got);
}

// أسباب النزول («الصحيح المسند») and الناسخ والمنسوخ («نواسخ القرآن»): entries on real ayahs, known anchors.
{
  const VERDICTS = ["rejects", "affirms", "partial", "undecided", "reported"];
  for (const [table, lo, hi] of [["asbab_nuzul", 150, 400], ["naskh_entries", 180, 400]] as const) {
    const c = one(`SELECT count(*) n, count(DISTINCT surah) surahs FROM ${table}`);
    check(`${table}: ${lo}–${hi} entries`, Number(c.n) >= lo && Number(c.n) <= hi, JSON.stringify(c));
    const bad = all(
      `SELECT e.surah || ':' || e.ayah_from || '-' || e.ayah_to k FROM ${table} e JOIN surahs s ON s.id = e.surah
       WHERE e.ayah_from < 1 OR e.ayah_to < e.ayah_from OR e.ayah_to > s.ayah_count`,
    );
    check(`${table}: every entry on ayahs of its surah`, bad.length === 0, JSON.stringify(bad.slice(0, 5)));
    const empty = all(`SELECT id FROM ${table} WHERE json_array_length(text) = 0`);
    check(`${table}: every entry has text`, empty.length === 0, JSON.stringify(empty.slice(0, 5)));
  }
  const on = (table: string, s: number, a: number) =>
    Number(one(`SELECT count(*) n FROM ${table} WHERE surah = ? AND ? BETWEEN ayah_from AND ayah_to`, s, a).n);
  check("asbab: 2:79 and 2:97 have a sabab", on("asbab_nuzul", 2, 79) > 0 && on("asbab_nuzul", 2, 97) > 0);
  check("asbab: 1:1 has none", on("asbab_nuzul", 1, 1) === 0);

  const opinions = one(`SELECT count(*) n, count(DISTINCT entry_id) entries FROM naskh_opinions`);
  check("naskh: one opinion per entry", opinions.n === opinions.entries && opinions.n === one("SELECT count(*) n FROM naskh_entries").n, JSON.stringify(opinions));
  const badVerdict = all(`SELECT position FROM naskh_opinions WHERE position NOT IN (${VERDICTS.map(() => "?").join(", ")})`, ...VERDICTS);
  check("naskh: every verdict is known", badVerdict.length === 0, JSON.stringify(badVerdict.slice(0, 3)));
  const position = (s: number, a: number) =>
    all(`SELECT position FROM naskh_opinions WHERE abrogated_surah = ? AND ? BETWEEN abrogated_ayah_from AND abrogated_ayah_to`, s, a)
      .map((r) => r.position)
      .join(",");
  check("naskh: Ibn al-Jawzi rejects the claim on 2:83", position(2, 83) === "rejects", position(2, 83));
  check("naskh: …and affirms it on 58:12", position(58, 12) === "affirms", position(58, 12));
  const refs = all("SELECT abrogating_ref r FROM naskh_opinions WHERE abrogating_ref IS NOT NULL").flatMap((r) => String(r.r).split(" "));
  const known = new Set(all("SELECT surah || ':' || ayah k FROM ayahs").map((r) => r.k));
  const badRefs = refs.filter((r) => !known.has(r));
  check(`naskh: the ${refs.length} abrogating ayahs cited are real ayahs`, refs.length > 50 && badRefs.length === 0, badRefs.slice(0, 5).join(" "));
  check("naskh: 9:5 is cited as abrogating", refs.includes("9:5"));
}

// القراءات («البدور الزاهرة», pipeline/qiraat.ts).
{
  check("qiraat: 10 readers and 20 rawis", one("SELECT count(*) n FROM qiraat_readers").n === 30);
  const q = one(`SELECT count(DISTINCT e.seq) n, count(DISTINCT a.surah) surahs FROM qiraat_entries e JOIN ayahs a ON a.id = e.ayah_id`);
  check("qiraat: 3k–5k items in all 114 surahs", Number(q.n) > 3000 && Number(q.n) < 5000 && q.surahs === 114, JSON.stringify(q));
  const words = new Map(all("SELECT id, text_uthmani FROM ayahs").map((a) => [a.id, String(a.text_uthmani).split(" ").filter((t) => t && isWordToken(t)).length]));
  const bad = all("SELECT ayah_id, word_from, word_to FROM qiraat_entries").filter(
    (r) => !(Number(r.word_from) >= 0 && Number(r.word_from) <= Number(r.word_to) && Number(r.word_to) < words.get(r.ayah_id)!),
  );
  check("qiraat: word positions are valid", bad.length === 0, JSON.stringify(bad.slice(0, 3)));
  const kinds = all("SELECT DISTINCT kind FROM qiraat_entries").map((r) => r.kind);
  check("qiraat: every kind is known", kinds.every((k) => ["farsh", "usul", "general"].includes(String(k))), kinds.join(","));
  const named = all("SELECT readers FROM qiraat_entries WHERE kind != 'general'").filter((r) => !r.readers);
  check("qiraat: every farsh or usul item names a reader", named.length === 0, String(named.length));
  const farshOn = (s: number, a: number, word: string) =>
    one(
      `SELECT count(*) n FROM qiraat_entries e JOIN ayahs a ON a.id = e.ayah_id
       WHERE a.surah = ? AND a.ayah = ? AND e.kind = 'farsh' AND e.headword = ?`,
      s, a, word,
    ).n;
  check("qiraat: «مالك يوم الدين» is on 1:4", farshOn(1, 4, "مالك يوم الدين") === 1);
  check("qiraat: «يكذبون» is on 2:10", farshOn(2, 10, "يكذبون") === 1);
  check("qiraat: «هزوا» is on 2:67", farshOn(2, 67, "هزوا") === 1);
  const split = one(`SELECT count(*) n, count(readings) split FROM qiraat_entries WHERE kind = 'farsh'`);
  check("qiraat: 90% of farsh rulings split into readings", Number(split.split) >= 0.9 * Number(split.n), JSON.stringify(split));
  const malik = one(
    `SELECT e.readings r FROM qiraat_entries e JOIN ayahs a ON a.id = e.ayah_id WHERE a.surah = 1 AND a.ayah = 4 AND e.kind = 'farsh'`,
  ).r;
  check(
    "qiraat: «مالك» is read with the alef by Hafs, without it by Warsh",
    !!malik && JSON.parse(String(malik)).some(([t, rs]: [string, string[]]) => t.startsWith("بإثبات") && rs.includes("hafs") && !rs.includes("warsh")),
    String(malik),
  );
  // «ويحسبون» 43:37: «عاصم», dropped from the book's text there, added back and marked (ADDED_BY_HAND).
  const yahsab = one(
    `SELECT e.text t, e.readings r FROM qiraat_entries e JOIN ayahs a ON a.id = e.ayah_id WHERE a.surah = 43 AND a.ayah = 37 AND e.headword = 'ويحسبون'`,
  );
  check(
    "qiraat: «ويحسبون» 43:37 is read with fatha by Hafs and Shu'ba, the added name marked",
    String(yahsab.t).includes("وعاصم [زِيد]") && JSON.parse(String(yahsab.r)).some(([t, rs]: [string, string[]]) => t.startsWith("فتح") && rs.includes("hafs") && rs.includes("shuba")),
    String(yahsab.r),
  );
  // The book against the printed riwayat (pipeline/qiraat-audit.ts): every rawi whose printed text
  // and the book disagree is explained, by his usul, a reading in waqf only, or by hand (EXPLAINED).
  // One unexplained is a misplaced item, a ruling misread, or a difference the comparison misses.
  const audit = auditQiraat(db);
  const open = audit.mismatches.filter((m) => !m.why);
  check("qiraat: no rawi disagrees with the printed riwayat unexplained", !open.length, `${audit.mismatches.length} explained of ${audit.checked} items; open: ${open.slice(0, 5).map((m) => `${m.at} «${m.headword}» ${m.rawi}`).join("; ")}`);
  const stale = staleExplanations(audit.mismatches);
  check("qiraat: every explanation by hand still explains a mismatch", !stale.length, stale.join("; "));
  const quarters = one(`SELECT count(*) n, sum(to_ayah_id < from_ayah_id) bad FROM qiraat_quarters`);
  check("qiraat: 400–600 quarter notes, none backwards", Number(quarters.n) >= 400 && Number(quarters.n) <= 600 && !quarters.bad, JSON.stringify(quarters));
}

// المتشابه اللفظي (pipeline/mutashabihat.ts): the classic pairs are found with their differences,
// the refrains as groups, and al-Karmani's notes are all on the text.
{
  const pair = (a: string, b: string) => {
    const [sa, aa] = a.split(":").map(Number);
    const [sb, ab] = b.split(":").map(Number);
    return one(
      `SELECT p.diffs_a, p.diffs_b FROM mutashabih_pairs p JOIN ayahs x ON x.id = p.ayah_a JOIN ayahs y ON y.id = p.ayah_b
       WHERE x.surah = ? AND x.ayah = ? AND y.surah = ? AND y.ayah = ?`, sa, aa, sb, ab,
    );
  };
  const differs = (a: string, b: string) => {
    const p = pair(a, b);
    return !!p && (p.diffs_a !== "[]" || p.diffs_b !== "[]");
  };
  check("mutashabihat: 2:60 and 7:160 differ (فانفجرت / فانبجست)", differs("2:60", "7:160"));
  check("mutashabihat: 2:35 and 7:19 differ (وكلا منها رغدا / فكلا من)", differs("2:35", "7:19"));
  check("mutashabihat: 2:58 and 7:161 differ", differs("2:58", "7:161"));
  check("mutashabihat: 6:32 and 57:20 share «الحياة الدنيا لعب ولهو»", !!pair("6:32", "57:20"));
  const refrain = one(
    `SELECT max(g.count) n FROM mutashabih_groups g JOIN mutashabih_group_places p ON p.group_id = g.id JOIN ayahs a ON a.id = p.ayah_id
     WHERE a.surah = 55 AND a.ayah = 13`,
  );
  check("mutashabihat: «فبأي آلاء ربكما تكذبان» is one group of 31", refrain.n === 31, JSON.stringify(refrain));
  const a = auditMutashabihat(db);
  check(
    "mutashabihat: 3000–6000 pairs, 800–1600 repeated spans",
    a.pairs >= 3000 && a.pairs <= 6000 && a.groups >= 800 && a.groups <= 1600,
    `${a.pairs} pairs, ${a.groups} groups`,
  );
  // Not all of the book's other places are parallels (it also quotes to explain), but those it names
  // after «وفي <surah>» mostly are: a fall here is a change that loses real ones.
  check("mutashabihat: 40 or more of al-Karmani's other places are found", a.found >= 40, `${a.found} of ${a.bookPlaces}`);
  const notes = one(`SELECT count(*) n, sum(ayah_id IS NULL) whole, count(DISTINCT surah) surahs FROM mutashabih_notes`);
  check("mutashabihat: al-Karmani's 584 notes in 113 surahs, 3 on a whole surah", notes.n === 584 && notes.whole === 3 && notes.surahs === 113, JSON.stringify(notes));
}

// The text in other riwayat (pipeline/riwayat.ts): each riwaya on every Hafs ayah, ending as many
// ayahs as its own count has.
{
  const COUNTS: Record<string, number> = { qalun: 6214, warsh: 6214, bazzi: 6220, qunbul: 6220, duri: 6217, susi: 6218, shubah: 6236 };
  const rows = all(`SELECT key, ayah_count, (SELECT count(*) FROM riwaya_ayahs WHERE riwaya = key) ayahs, reader FROM riwayat ORDER BY sort`);
  check("riwayat: 7 riwayat", rows.length === 7, rows.map((r) => r.key).join(","));
  const read = rows.filter((r) => r.reader).map((r) => r.key).join(",");
  check("riwayat: Warsh, Qalun and al-Duri are the reader's, the rest only compared", read === "warsh,qalun,duri", read);
  for (const r of rows) {
    const key = String(r.key);
    const ends = all("SELECT ends FROM riwaya_ayahs WHERE riwaya = ?", key).reduce((n, x) => n + (JSON.parse(String(x.ends)) as unknown[]).length, 0);
    check(`riwayat: ${key} covers the 6236 Hafs ayahs and ends its ${COUNTS[key]}`, r.ayahs === 6236 && r.ayah_count === COUNTS[key] && ends === COUNTS[key], JSON.stringify({ ...r, ends }));
  }
  const diffOn = (riwaya: string, s: number, a: number, hafs: string) =>
    (JSON.parse(String(one(`SELECT diffs FROM riwaya_ayahs r JOIN ayahs a ON a.id = r.ayah_id WHERE riwaya = ? AND a.surah = ? AND a.ayah = ?`, riwaya, s, a).diffs)) as [number, string][]).some(
      ([, h]) => h === hafs,
    );
  check("riwayat: Warsh reads «هُزُوࣰا» (2:67) differently", diffOn("warsh", 2, 67, "هُزُوࣰا"));
  check("riwayat: Qalun reads «مَٰلِكِ» (1:4) differently", diffOn("qalun", 1, 4, "مَٰلِكِ"));
  check("riwayat: Shu'ba reads «ٱلرَّحِيمِ» (1:1) as Hafs", !diffOn("shubah", 1, 1, "ٱلرَّحِيمِ"));

  // Each riwaya's own mushaf: 604 pages of 15 lines (8 on the first two), its surahs starting in order,
  // its words all on a page, and the differences sorted into farsh and usul in sensible numbers.
  for (const r of rows) {
    const key = String(r.key);
    const lines = all("SELECT page, count(*) n FROM riwaya_lines WHERE riwaya = ? GROUP BY page", key);
    const badPages = lines.filter((l) => Number(l.n) !== (Number(l.page) <= 2 ? 8 : 15)).map((l) => l.page);
    check(`riwayat: ${key} has 604 pages of 15 lines`, lines.length === 604 && !badPages.length, badPages.join(","));
    const starts = all("SELECT page FROM riwaya_lines WHERE riwaya = ? AND kind = 'surah_name' ORDER BY surah", key).map((x) => Number(x.page));
    check(`riwayat: ${key}'s 114 surahs start in order`, starts.length === 114 && starts.every((p, i) => !i || p >= starts[i - 1]), starts.slice(0, 5).join(","));
    const w = one(
      `SELECT count(*) n, sum(page IS NULL) nopage, sum(kind = 'farsh') farsh, sum(kind = 'usul') usul, sum(division = 'juz') juz,
              sum(division IN ('juz', 'hizb')) hizb, count(division) parts, (SELECT parts FROM riwayat WHERE key = ?) per,
              (SELECT max(page) FROM riwaya_pages WHERE riwaya = ?) pages FROM riwaya_words WHERE riwaya = ?`,
      key,
      key,
      key,
    );
    // Each juz on a hizb's first word and each hizb on a part's: one mark each on the page.
    check(
      `riwayat: ${key}'s words are all on its pages, with 30 juz, 60 hizb, their parts, 300–1200 farsh and 100–8000 usul differences`,
      Number(w.n) > 77000 && !w.nopage && w.juz === 30 && w.hizb === 60 && w.parts === 60 * Number(w.per) && w.pages === 604 && Number(w.farsh) >= 300 && Number(w.farsh) <= 1200 && Number(w.usul) >= 100 && Number(w.usul) <= 8000,
      JSON.stringify(w),
    );
  }
  const kindOn = (riwaya: string, s: number, a: number, text: string) =>
    one(`SELECT w.kind FROM riwaya_words w JOIN ayahs a ON a.id = w.hafs_ayah_id WHERE riwaya = ? AND a.surah = ? AND a.ayah = ? AND hafs_form = ?`, riwaya, s, a, text)?.kind;
  check("riwayat: Qalun's «مَلِكِ» (1:4) is farsh", kindOn("qalun", 1, 4, "مَٰلِكِ") === "farsh");
  check("riwayat: Warsh's «يُومِنُونَ» (2:3) is usul", kindOn("warsh", 2, 3, "يُؤۡمِنُونَ") === "usul");
}

// The recordings' times (pipeline/recitations.ts): as many ayahs in each surah as the riwaya has.
for (const r of RECORDINGS) {
  const counts = (
    r.riwaya === "hafs"
      ? all("SELECT ayah_count n FROM surahs ORDER BY id")
      : all("SELECT max(ayah) n FROM riwaya_words WHERE riwaya = ? GROUP BY surah ORDER BY surah", r.riwaya)
  ).map((x) => Number(x.n));
  const times = JSON.parse(readFileSync(join(RECITATIONS_DIR, `${r.id}.json`), "utf8")) as RecitationTimes;
  const bad = counts.flatMap((n, i) => (times[i]?.length === n + 2 ? [] : [i + 1]));
  check(`recitations: ${r.id} has a time for every ayah`, counts.length === 114 && times.length === 114 && !bad.length, bad.join(","));
  if (!r.words) continue;
  // Its words' (pipeline/recitation-words.ts): in order, none that is not in the ayah, all of them, and about where the ayah is.
  const lengths = all("SELECT surah, ayah, text_uthmani t FROM ayahs ORDER BY id").map((x) => [Number(x.surah), Number(x.ayah), String(x.t).split(" ").filter((t) => t && isWordToken(t)).length]);
  const words = JSON.parse(readFileSync(join(WORDS_DIR, `${r.id}.json`), "utf8")) as WordTimes[];
  const wrong: string[] = [];
  let timed = 0;
  for (const [s, a, n] of lengths) {
    const entries = words[s - 1]?.[a - 1];
    if (entries?.length === 0) continue; // followed as an ayah
    timed++;
    let word = -1;
    let last = -Infinity;
    const said = new Set<number>();
    let ok = !!entries;
    for (const e of entries ?? []) {
      const [w, t] = typeof e === "number" ? [word + 1, e] : e;
      ok &&= w >= 0 && w < n && t > last;
      said.add((word = w));
      last = t;
    }
    ok &&= said.size === n && last > times[s - 1][a] - 3000 && last < times[s - 1][a + 1] + 1000;
    if (!ok) wrong.push(`${s}:${a}`);
  }
  check(`recitations: ${r.id}'s words`, !wrong.length && timed > 6000, `${timed} ayahs${wrong.length ? `; wrong: ${wrong.length}: ${wrong.slice(0, 20).join(", ")}` : ""}`);
}

db.close();
if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nall checks passed");
