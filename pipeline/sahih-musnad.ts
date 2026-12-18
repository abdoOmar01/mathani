// Builds pipeline/sources/sahih-musnad.json, the asbab al-nuzul of «الصحيح المسند من أسباب النزول»
// (pipeline/nuzul.ts), from the book's pages on Shamela. Run it only to refresh that file, which is
// committed: the site build reads the file and never contacts Shamela.
// Pages are cached in data/raw/shamela-11547/ (one request a second when missing).
// Usage: node pipeline/sahih-musnad.ts [--force]   (--force: fetch every page again)
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { quranWords, surahNames, locateQuote, type QuranWords } from "./quote.ts";
import {
  SAHIH_MUSNAD_BOOK, SAHIH_MUSNAD_FILE, SAHIH_MUSNAD_PAGES, parseSahihMusnad, type AsbabEntry, type BookPage, type SahihMusnadFile,
} from "./nuzul.ts";
import { pageParts, printedPage, shamelaPage } from "./shamela.ts";

/**
 * Entries whose ayah numbers the book gets wrong or leaves out, by "surah:printed page:start of the
 * quote" -> [first, last] ayah. They are set as given, not checked against a quote.
 */
const AYAH_FIXES: Record<string, [number, number]> = {
  // Surahs whose sabab the book gives for the surah as a whole, quoting none of its ayahs:
  // المزمل (the night prayer of its opening, lightened by its last ayah), الضحى (its opening), المسد.
  "73:222:": [1, 20],
  "93:233:": [1, 3],
  "111:238:": [1, 5],
  // The book gives the range in words the parser doesn't read: «من آية ١٠٦-١٠٨».
  "5:91:يَا أَيُّهَا الَّذِينَ آ": [106, 108],
  // Headed «الآيات» or with no number, where the narration bounds the passage itself: the ayahs it
  // quotes, «إلى قوله {سِحْرٌ مُسْتَمِرٌّ}», «إلى قوله {وَاللَّهُ بِمَا تَعْمَلُونَ بَصِيرٌ}», «حتى ختمها»,
  // «إلى {تَتُوبَا إِلَى اللَّهِ}», «إلى قوله {مَنْ يَخْشَاهَا}», «… كَلَّا لا تُطِعْهُ».
  "54:201:": [1, 2],
  "60:209:": [1, 3],
  "61:212:": [1, 14],
  "66:217:": [1, 4],
  "72:221:": [1, 2],
  "74:223:": [1, 5],
  "74:225:ذَرْنِي وَمَنْ خَلَقْتُ ": [11, 13],
  "79:228:يَسْأَلونَكَ عَنِ السَّا": [42, 45],
  "96:235:كَلَّا إِنَّ الْأِنْسَان": [6, 19],
};

/** The book's pages, as `parseSahihMusnad` reads them (the index at the end is left out). */
export async function sahihMusnadPages(force = false): Promise<BookPage[]> {
  const pages: BookPage[] = [];
  for (let id = 1; id < SAHIH_MUSNAD_PAGES; id++) {
    const html = await shamelaPage(SAHIH_MUSNAD_BOOK, id, force);
    pages.push({ id, printed: printedPage(html, id), ...pageParts(html) });
  }
  return pages;
}

/** Checks each entry's ayahs against its quote, fills in missing numbers, and lists what disagrees. */
export function checkAyahs(entries: AsbabEntry[], words: QuranWords): string[] {
  const problems: string[] = [];
  for (const e of entries) {
    const key = `${e[0]}:${e[7]}:${e[3].slice(1, 25)}`;
    const fix = AYAH_FIXES[key];
    if (fix) {
      [e[1], e[2]] = fix;
      continue;
    }
    // An entry without a quote of its own (a short surah's sabab): the first ayah its text quotes.
    const found = locateQuote(e[3] || e[4].join(" "), e[0], words, e[1] ? [e[1], e[2]] : undefined);
    const count = words.counts[e[0] - 1];
    if (!e[1]) {
      if (found) [e[1], e[2]] = [found, found];
      problems.push(`${found ? "located" : "NOT LOCATED"} ${e[0]}:${found ?? "?"} (${e[3] ? "no number in the book" : "no quote of its own"}) «${e[3].slice(0, 60)}» [${key}]`);
    } else if (e[1] < 1 || e[2] > count || e[2] < e[1]) {
      problems.push(`BAD NUMBER ${e[0]}:${e[1]}-${e[2]} «${e[3].slice(0, 60)}» [${key}]`);
    } else if (!found) {
      problems.push(`quote not found ${e[0]}:${e[1]}-${e[2]} «${e[3].slice(0, 60)}» [${key}]`);
    } else if (found < e[1] || found > e[2]) {
      problems.push(`MISMATCH ${e[0]}:${e[1]}-${e[2]} but the quote is ${e[0]}:${found} «${e[3].slice(0, 60)}» [${key}]`);
    }
  }
  return problems;
}

if (import.meta.main) {
  const force = process.argv.includes("--force");
  const words = quranWords();
  const { entries, problems } = parseSahihMusnad(await sahihMusnadPages(force), surahNames());
  problems.push(...checkAyahs(entries, words));
  const kept = entries.filter((e) => e[1] > 0);

  const out: SahihMusnadFile = {
    source: {
      title: "الصحيح المسند من أسباب النزول",
      author: "مقبل بن هادي الوادعي",
      edition: "مكتبة ابن تيمية، القاهرة، الطبعة الرابعة مزيدة ومنقحة ١٤٠٨هـ - ١٩٨٧م",
      url: `https://shamela.ws/book/${SAHIH_MUSNAD_BOOK}`,
      fetchedAt: new Date().toISOString().slice(0, 10),
    },
    entries: kept,
  };
  // One entry per line: readable diffs when the file is refreshed or corrected by hand.
  const json = `{\n"source": ${JSON.stringify(out.source)},\n"entries": [\n${kept.map((e) => JSON.stringify(e)).join(",\n")}\n]\n}\n`;
  mkdirSync(join(SAHIH_MUSNAD_FILE, ".."), { recursive: true });
  writeFileSync(SAHIH_MUSNAD_FILE, json);

  const surahs = new Set(kept.map((e) => e[0]));
  console.log(`sahih-musnad: ${kept.length} entries in ${surahs.size} surahs (${entries.length - kept.length} dropped)`);
  for (const p of problems) console.log(`  ${p}`);
}
