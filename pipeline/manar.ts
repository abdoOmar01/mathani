// Builds pipeline/sources/manar.json, where to stop in each ayah and why, from «منار الهدى في بيان
// الوقف والابتدا» by الأشموني (pipeline/waqf.ts) on Shamela. Run it only to refresh that file, which is
// committed: the site build reads the file and never contacts Shamela. Pages are cached in
// data/raw/shamela-6496/ (one request a second when missing). Usage: node pipeline/manar.ts [--force]
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { surahByName } from "./nuzul.ts";
import { quranWords, surahNames } from "./quote.ts";
import { pageParts, printedPage, shamelaPage } from "./shamela.ts";
import { MANAR_BOOK, MANAR_FILE, MANAR_PAGES, applyFixes, parseManar, placeManar, type ManarFile, type ManarPage, type Place } from "./waqf.ts";
import { LAST_TWO_PAGE, MANAR_FIXES, PLACES_BY_HAND, lastTwo } from "./waqf-by-hand.ts";

const force = process.argv.includes("--force");
const pages: ManarPage[] = [];
for (let id = MANAR_PAGES.from; id <= MANAR_PAGES.to; id++) {
  const html = await shamelaPage(MANAR_BOOK, id, force);
  pages.push({ id, printed: printedPage(html, id), lines: pageParts(html).lines });
}
const names = surahNames();
const { paragraphs, problems } = parseManar(applyFixes(pages, MANAR_FIXES), (name) => surahByName(name, names));
const quran = quranWords();
const { items, unplaced, left, moved, unused } = placeManar(paragraphs, quran, PLACES_BY_HAND);
const lastPage = pages.find((p) => p.id === LAST_TWO_PAGE.page)!;
if (!lastPage.lines.some((l) => l.startsWith(LAST_TWO_PAGE.text))) problems.push("the text on الفلق والناس has changed");
items.push(
  ...lastTwo(lastPage.printed, (surah) =>
    Array.from({ length: quran.counts[surah - 1] }, (_, i): Place => {
      const last = quran.of(surah, i + 1)!.length - 1;
      return [i + 1, last, last];
    }),
  ),
);

const file: ManarFile = {
  source: {
    title: "منار الهدى في بيان الوقف والابتدا",
    author: "أحمد بن عبد الكريم بن محمد الأشموني",
    edition: "تحقيق عبد الرحيم الطرهوني، دار الحديث، القاهرة، ٢٠٠٨",
    url: `https://shamela.ws/book/${MANAR_BOOK}`,
    fetchedAt: new Date().toISOString().slice(0, 10),
  },
  entries: items
    .filter((i) => i.stops.length)
    .map((i) => [i.surah, i.stops.map((s) => [...s.place, s.grades, s.conditional ? 1 : 0]), i.text, i.page, i.printed]),
};

const stops = items.flatMap((i) => i.stops);
const grades: Record<string, number> = {};
for (const s of stops) grades[s.grades[0] ?? "-"] = (grades[s.grades[0] ?? "-"] ?? 0) + 1;
console.log(`manar: ${file.entries.length} paragraphs on ${stops.length} places in ${new Set(items.map((i) => i.surah)).size} surahs`);
console.log(`  grades: ${Object.entries(grades).sort((a, b) => b[1] - a[1]).map(([g, n]) => `${g} ${n}`).join("، ")}; ${stops.filter((s) => s.conditional).length} conditional`);
console.log(`  misnumbered ayahs put right (${moved.length}): ${moved.join("; ")}`);
console.log(`  words after «ومثله» left in the text, not found before the next stop (${left.length}): ${left.join("; ")}`);
const covered = new Set(file.entries.map((e) => e[0]));
for (let s = 1; s <= 114; s++) if (!covered.has(s)) problems.push(`nothing on surah ${s}`);
const wrong = [...problems, ...unplaced.map((u) => `not placed: ${u}`), ...unused.map((u) => `PLACES_BY_HAND not used: ${u}`)];
if (wrong.length) {
  // Every numbered quote must be on its words: fix the parser, or pipeline/waqf-by-hand.ts.
  console.error(wrong.map((w) => `  ${w}`).join("\n"));
  process.exit(1);
}
mkdirSync(dirname(MANAR_FILE), { recursive: true });
// One paragraph per line, so a slip can be fixed by hand.
writeFileSync(MANAR_FILE, `{\n"source": ${JSON.stringify(file.source)},\n"entries": [\n${file.entries.map((e) => JSON.stringify(e)).join(",\n")}\n]\n}\n`);
console.log(`wrote ${MANAR_FILE}`);
