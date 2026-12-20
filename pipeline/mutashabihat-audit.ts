// What the computed المتشابه اللفظي (pipeline/mutashabihat.ts) finds, and how it compares with
// al-Karmani's «البرهان» (data/quran.db, after build-db): node pipeline/mutashabihat-audit.ts [count]
//
// The book quotes many ayahs only to explain («كما في قوله…»), so not every place it names in another
// surah is a similar place; what it names after «وفي <surah>» mostly is. The share of those that the
// computation also pairs with the item's ayah is its recall, which pipeline/checks.ts keeps from
// falling. The places listed as missed are for review: a missed parallel calls for a change of
// THRESHOLDS or of the alignment, not for a list by hand (the book's own places are shown with its
// note either way).
import { DatabaseSync } from "node:sqlite";
import { DB_PATH } from "./common.ts";

export interface MutashabihAudit {
  pairs: number;
  withDiffs: number;
  groups: number;
  /** Ayahs in at least one pair or group. */
  ayahs: number;
  /** The book's places in another surah than its item's ayah, and those the computation pairs with it. */
  bookPlaces: number;
  found: number;
  missed: string[];
}

export function auditMutashabihat(db: DatabaseSync): MutashabihAudit {
  const n = (sql: string) => Number((db.prepare(sql).get() as { n: number }).n);
  const related = new Set<string>();
  for (const r of db.prepare("SELECT ayah_a a, ayah_b b FROM mutashabih_pairs").all() as { a: number; b: number }[]) {
    related.add(`${r.a}:${r.b}`);
    related.add(`${r.b}:${r.a}`);
  }
  const inGroups = db.prepare("SELECT group_id g, ayah_id a FROM mutashabih_group_places").all() as { g: number; a: number }[];
  const byGroup = new Map<number, number[]>();
  for (const r of inGroups) byGroup.set(r.g, [...(byGroup.get(r.g) ?? []), r.a]);
  for (const list of byGroup.values()) for (const a of list) for (const b of list) if (a !== b) related.add(`${a}:${b}`);

  const ref = db.prepare("SELECT surah, ayah FROM ayahs WHERE id = ?");
  const at = (id: number) => {
    const r = ref.get(id) as { surah: number; ayah: number };
    return `${r.surah}:${r.ayah}`;
  };
  let bookPlaces = 0;
  let found = 0;
  const missed: string[] = [];
  const notes = db.prepare("SELECT n.seq, n.ayah_id, n.text, n.quotes, a.surah FROM mutashabih_notes n JOIN ayahs a ON a.id = n.ayah_id").all() as {
    seq: number; ayah_id: number; text: string; quotes: string; surah: number;
  }[];
  for (const note of notes) {
    for (const [start, end, id] of JSON.parse(note.quotes) as number[][]) {
      // Only a quote right after «وفي <surah>» or «في <surah>»: the book's other place.
      const before = note.text.slice(Math.max(0, start - 30), start);
      if (!/(?:^|\s)و?فِ?ي\s+(?:سُ?ورَ?ة\s+)?\S+(?:\s+\S+)?\s*$/.test(before)) continue;
      const other = ref.get(id) as { surah: number };
      if (other.surah === note.surah) continue;
      bookPlaces++;
      if (related.has(`${note.ayah_id}:${id}`)) found++;
      else missed.push(`${note.seq} ${at(note.ayah_id)} ~ ${at(id)} ${note.text.slice(start, end)}`);
    }
  }
  return {
    pairs: n("SELECT count(*) n FROM mutashabih_pairs"),
    withDiffs: n("SELECT count(*) n FROM mutashabih_pairs WHERE diffs_a != '[]' OR diffs_b != '[]'"),
    groups: n("SELECT count(*) n FROM mutashabih_groups"),
    ayahs: n("SELECT count(*) n FROM (SELECT ayah_a id FROM mutashabih_pairs UNION SELECT ayah_b FROM mutashabih_pairs UNION SELECT ayah_id FROM mutashabih_group_places)"),
    bookPlaces,
    found,
    missed,
  };
}

if (import.meta.main) {
  const db = new DatabaseSync(DB_PATH, { readOnly: true });
  const a = auditMutashabihat(db);
  const count = Number(process.argv[2] ?? 40);
  console.log(`${a.pairs} pairs (${a.withDiffs} with differences), ${a.groups} repeated spans, on ${a.ayahs} ayahs`);
  console.log(`al-Karmani's places in another surah: ${a.bookPlaces}, paired by the computation: ${a.found} (${Math.round((100 * a.found) / a.bookPlaces)}%)`);
  console.log(`missed (${a.missed.length}), the first ${Math.min(count, a.missed.length)}:`);
  for (const m of a.missed.slice(0, count)) console.log(`  ${m}`);
  db.close();
}
