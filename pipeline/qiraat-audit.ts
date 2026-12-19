// Cross-checks «البدور الزاهرة» against the printed riwayat (data/quran.db, after build-db):
// node pipeline/qiraat-audit.ts [count]
//
// For each farsh item split into readings, a rawi with a printed text should read as Hafs exactly when
// the ruling puts him with Hafs. A mismatch is an item placed on the wrong words, a ruling split
// wrongly, or a difference the texts' comparison (pipeline/riwayat.ts readingKey) does not see.
import { DatabaseSync } from "node:sqlite";
import { DB_PATH } from "./common.ts";

export interface Mismatch {
  at: string;
  headword: string;
  rawi: string;
  book: "as-hafs" | "differs";
}

export function auditQiraat(db: DatabaseSync): { checked: number; mismatches: Mismatch[] } {
  const rawiOf = new Map((db.prepare("SELECT key, rawi FROM riwayat").all() as { key: string; rawi: string }[]).map((r) => [r.key, r.rawi]));
  const items = db
    .prepare(
      `SELECT a.surah, a.ayah, e.headword, e.readings, e.forms FROM qiraat_entries e JOIN ayahs a ON a.id = e.ayah_id
       WHERE e.kind = 'farsh' AND e.repeat = 0 AND e.readings IS NOT NULL AND e.forms IS NOT NULL ORDER BY e.seq`,
    )
    .all() as { surah: number; ayah: number; headword: string; readings: string; forms: string }[];
  const mismatches: Mismatch[] = [];
  let checked = 0;
  for (const it of items) {
    const readings = JSON.parse(it.readings) as [string, string[], string][];
    const forms = JSON.parse(it.forms) as [string, string[]][];
    const readingOf = (rawi: string) => readings.findIndex(([, rs]) => rs.includes(rawi));
    const hafs = readingOf("hafs");
    if (hafs < 0) continue; // the ruling does not say what Hafs reads: nothing to compare
    checked++;
    for (const [, keys] of forms) {
      for (const k of keys) {
        if (k === "hafs") continue;
        const rawi = rawiOf.get(k)!;
        const r = readingOf(rawi);
        // A reading «بخلف» has two ways, one of them perhaps Hafs's.
        if (r < 0 || readings[r][2]) continue;
        const printedAsHafs = forms[0][1].includes(k);
        if (printedAsHafs !== (r === hafs)) mismatches.push({ at: `${it.surah}:${it.ayah}`, headword: it.headword, rawi, book: r === hafs ? "as-hafs" : "differs" });
      }
    }
  }
  return { checked, mismatches };
}

if (import.meta.main) {
  const db = new DatabaseSync(DB_PATH, { readOnly: true });
  const { checked, mismatches } = auditQiraat(db);
  const items = new Set(mismatches.map((m) => `${m.at} ${m.headword}`));
  console.log(`${checked} farsh items checked; ${items.size} items, ${mismatches.length} rawis disagree with the printed texts`);
  const count = Number(process.argv[2] ?? 40);
  const byItem = new Map<string, Mismatch[]>();
  for (const m of mismatches) byItem.set(`${m.at} «${m.headword}»`, [...(byItem.get(`${m.at} «${m.headword}»`) ?? []), m]);
  for (const [k, ms] of [...byItem].slice(0, count)) console.log(`  ${k}: ${ms.map((m) => `${m.rawi} ${m.book === "as-hafs" ? "printed differently" : "printed as Hafs"}`).join(", ")}`);
}
