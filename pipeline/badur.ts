// Builds pipeline/sources/badur.json, the qira'at of the ten readers, word by word, from «البدور
// الزاهرة في القراءات العشر المتواترة» by عبد الفتاح القاضي (pipeline/qiraat.ts) on Shamela. Run it
// only to refresh that file, which is committed: the site build reads the file and never contacts
// Shamela. Pages are cached in data/raw/shamela-57/ (one request a second when missing).
// Usage: node pipeline/badur.ts [--force]
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { surahByName } from "./nuzul.ts";
import {
  BADUR_BOOK, BADUR_FILE, BADUR_PAGES, CONTINUATIONS, ADDED_BY_HAND, CORRECTIONS_BY_HAND, PLACES_BY_HAND, SPELLING_BY_HAND, applyCorrections, classify, parseBadur, placeItems,
  type BadurFile, type Page,
} from "./qiraat.ts";
import { quranWords, surahNames } from "./quote.ts";
import { pageParts, printedPage, shamelaPage } from "./shamela.ts";

const force = process.argv.includes("--force");
const pages: Page[] = [];
for (let id = BADUR_PAGES.from; id <= BADUR_PAGES.to; id++) {
  const html = await shamelaPage(BADUR_BOOK, id, force);
  pages.push({ id, printed: printedPage(html, id), lines: pageParts(html).lines });
}
const names = surahNames();
const blocks = parseBadur(applyCorrections(pages, [...CORRECTIONS_BY_HAND, ...SPELLING_BY_HAND, ...ADDED_BY_HAND]), (name) => surahByName(name, names));
const { items, quarters, unplaced, merged } = placeItems(blocks, quranWords(), PLACES_BY_HAND, CONTINUATIONS);

const file: BadurFile = {
  source: {
    title: "البدور الزاهرة في القراءات العشر المتواترة من طريقي الشاطبية والدرة",
    author: "عبد الفتاح القاضي",
    edition: "دار الكتاب العربي، بيروت، الطبعة الأولى ١٤٠١ هـ، مع تصويبات أبي خالد السلمي",
    url: `https://shamela.ws/book/${BADUR_BOOK}`,
    fetchedAt: new Date().toISOString().slice(0, 10),
  },
  items: items.map((i) => [i.surah, i.ayah, i.from, i.to, i.headword, i.text, classify(i.text), i.page, i.printed, i.also]),
  quarters: quarters.map((q) => [q.from[0], q.from[1], q.to[0], q.to[1], q.title, q.lines, q.page, q.printed]),
};

const kinds: Record<string, number> = {};
for (const i of file.items) kinds[i[6]] = (kinds[i[6]] ?? 0) + 1;
const surahs = new Set(file.items.map((i) => i[0]));
console.log(`badur: ${file.items.length} items (${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(", ")}) in ${surahs.size} surahs, ${file.quarters.length} quarter notes`);
console.log(`  ${merged} quoted lines of quarter lists kept with their list`);
if (unplaced.length) {
  // Every item must be on its words: fix the parser, or add the item to PLACES_BY_HAND or
  // CONTINUATIONS (pipeline/qiraat.ts), then run again.
  console.error(`  ${unplaced.length} items not placed:`);
  for (const u of unplaced) console.error(`    ${u}`);
  process.exit(1);
}
mkdirSync(dirname(BADUR_FILE), { recursive: true });
// One item per line, so a slip can be fixed by hand.
writeFileSync(
  BADUR_FILE,
  `{\n"source": ${JSON.stringify(file.source)},\n"items": [\n${file.items.map((i) => JSON.stringify(i)).join(",\n")}\n],\n"quarters": [\n${file.quarters.map((q) => JSON.stringify(q)).join(",\n")}\n]\n}\n`,
);
console.log(`wrote ${BADUR_FILE}`);
