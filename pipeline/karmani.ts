// Builds pipeline/sources/karmani.json, the explanations of المتشابه اللفظي from «أسرار التكرار في
// القرآن = البرهان في توجيه متشابه القرآن» by أبو القاسم الكرماني (pipeline/mutashabihat.ts) on
// Shamela. Run it only to refresh that file, which is committed: the site build reads the file and
// never contacts Shamela. Pages are cached in data/raw/shamela-3580/ (one request a second when
// missing). Usage: node pipeline/karmani.ts [--force]
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import {
  KARMANI_BOOK, KARMANI_FILE, KARMANI_FIXES, KARMANI_PAGES, KARMANI_PLACES_BY_HAND, KARMANI_SURAH_BY_HAND,
  allAyahs, findSimilar, parseKarmani, placeKarmani, relatedAyahs, type KarmaniFile, type KarmaniPage,
} from "./mutashabihat.ts";
import { quranWords, surahNames } from "./quote.ts";
import { pageParts, printedPage, shamelaPage } from "./shamela.ts";

const force = process.argv.includes("--force");
const pages: KarmaniPage[] = [];
for (let id = 1; id <= KARMANI_PAGES; id++) {
  const html = await shamelaPage(KARMANI_BOOK, id, force);
  pages.push({ id, printed: printedPage(html, id), lines: pageParts(html).lines });
}
const names = surahNames();
const quran = quranWords();
const ayahs = allAyahs(quran);
const { items: raw, skipped } = parseKarmani(pages, names, KARMANI_FIXES, KARMANI_SURAH_BY_HAND);
const { items, unplaced } = placeKarmani(raw, quran, names, relatedAyahs(ayahs, findSimilar(ayahs)), KARMANI_PLACES_BY_HAND);

const file: KarmaniFile = {
  source: {
    title: "أسرار التكرار في القرآن المسمى البرهان في توجيه متشابه القرآن",
    author: "محمود بن حمزة بن نصر، أبو القاسم برهان الدين الكرماني",
    edition: "تحقيق عبد القادر أحمد عطا، دار الفضيلة",
    url: `https://shamela.ws/book/${KARMANI_BOOK}`,
    fetchedAt: new Date().toISOString().slice(0, 10),
  },
  items: items.map((i) => [
    i.seq, i.surah, i.ayah, i.page, i.printed, i.text,
    i.quotes.filter((q) => q.place).map((q) => [q.at[0], q.at[1], ...q.place!]),
  ]),
};

const quotes = items.flatMap((i) => i.quotes);
console.log(`karmani: ${items.length} items in ${new Set(items.map((i) => i.surah)).size} surahs (${items.filter((i) => !i.ayah).length} on a whole surah)`);
console.log(`  ${quotes.filter((q) => q.place).length} of ${quotes.length} quotes placed; numbers the book skips: ${skipped.join(", ") || "none"}`);
if (unplaced.length) {
  // Every item must be on an ayah or, by hand, on its surah: add it to KARMANI_PLACES_BY_HAND.
  console.error(`  ${unplaced.length} items not placed: ${unplaced.join(", ")}`);
  process.exit(1);
}
mkdirSync(dirname(KARMANI_FILE), { recursive: true });
// One item per line, so a slip can be fixed by hand.
writeFileSync(KARMANI_FILE, `{\n"source": ${JSON.stringify(file.source)},\n"items": [\n${file.items.map((i) => JSON.stringify(i)).join(",\n")}\n]\n}\n`);
console.log(`wrote ${KARMANI_FILE}`);
