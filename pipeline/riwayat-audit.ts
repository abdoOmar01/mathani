// Lists the most frequent kinds of difference between each riwaya's words and Hafs's, for checking
// that readingKey (pipeline/riwayat.ts) tells a reading from a way of writing: each difference is
// reduced to the part of the two keys that differs, with the code points spelled out, and grouped.
//
//   node pipeline/riwayat-audit.ts [riwaya] [count]
import { HAFS_FILE, RIWAYAT, alignWords, readMushaf, readingKey } from "./riwayat.ts";

const only = process.argv[2];
const top = Number(process.argv[3] ?? 40);
const cp = (s: string) => [...s].map((c) => (/[\u0621-\u064A]/.test(c) ? c : `U+${c.codePointAt(0)!.toString(16).toUpperCase()}`)).join(" ");

/** The part of a and b between their common start and end. */
function core(a: string, b: string): [string, string] {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return [a.slice(i, a.length - j), b.slice(i, b.length - j)];
}

const hafs = readMushaf(HAFS_FILE.key);
for (const r of RIWAYAT) {
  if (only && r.key !== only) continue;
  const groups = new Map<string, { n: number; example: string }>();
  let total = 0;
  for (const w of alignWords(hafs, readMushaf(r.key))) {
    if (w.hafs === null) continue;
    total++;
    const [a, b] = core(readingKey(w.hafs.replace(/ /g, "")), readingKey(w.text));
    const key = `${cp(a) || "∅"}  →  ${cp(b) || "∅"}`;
    const g = groups.get(key) ?? { n: 0, example: `${w.surah}:${w.hafsAyah} ${w.hafs} / ${w.text}` };
    g.n++;
    groups.set(key, g);
  }
  console.log(`\n${r.key}: ${total} words read differently, ${groups.size} kinds`);
  for (const [k, g] of [...groups].sort((x, y) => y[1].n - x[1].n).slice(0, top)) {
    console.log(`${String(g.n).padStart(6)}  ${k.padEnd(40)}  ${g.example}`);
  }
}
