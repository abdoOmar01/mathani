// Sanity checks for data/quran.db. Usage: node pipeline/checks.ts
import { DatabaseSync } from "node:sqlite";
import { DB_PATH, TAFSIRS } from "./common.ts";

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

// Every ayah is covered by exactly one entry of every tafsir.
for (const t of TAFSIRS) {
  const r = one(
    `SELECT
       (SELECT count(*) FROM ayahs a WHERE NOT EXISTS (
          SELECT 1 FROM tafsir_entries e WHERE e.source_id = ? AND e.surah = a.surah
            AND a.ayah BETWEEN e.ayah_from AND e.ayah_to)) uncovered,
       (SELECT count(*) FROM ayahs a WHERE (
          SELECT count(*) FROM tafsir_entries e WHERE e.source_id = ? AND e.surah = a.surah
            AND a.ayah BETWEEN e.ayah_from AND e.ayah_to) > 1) overlapping,
       (SELECT max(ayah_to - ayah_from + 1) FROM tafsir_entries WHERE source_id = ?) widest`,
    t.slug, t.slug, t.slug,
  );
  check(
    `tafsir ${t.slug} covers every ayah once`,
    r.uncovered === 0 && r.overlapping === 0,
    `uncovered=${r.uncovered} overlapping=${r.overlapping} widest passage=${r.widest} ayahs`,
  );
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

db.close();
if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nall checks passed");
