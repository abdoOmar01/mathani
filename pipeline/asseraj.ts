// Builds pipeline/sources/asseraj.json, the word meanings of «السراج في بيان غريب القرآن»
// (pipeline/gharib.ts), from the book's 428 pages on Shamela. Run it only to refresh that file,
// which is committed: the site build reads the file and never contacts Shamela.
// Pages are cached in data/raw/shamela-14531/ (one request a second when missing).
// Usage: node pipeline/asseraj.ts [--force]   (--force: fetch every page again)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RAW_DIR } from "./common.ts";
import {
  ASSERAJ_BOOK, ASSERAJ_FILE, ASSERAJ_PAGES, asserajPageUrl, parseAsserajPage, type AsserajFile, type GharibEntry,
} from "./gharib.ts";

const CACHE = join(RAW_DIR, `shamela-${ASSERAJ_BOOK}`);

/**
 * Misprints in the book's ayah numbers that the build cannot correct by itself (it only looks one
 * ayah either side, pipeline/gharib.ts placeEntry): "surah:ayah:headword" -> the right ayah.
 */
const AYAH_FIXES: Record<string, number> = {
  // Listed right after 2:87 «وَأَيَّدْنَاهُ»; the digits are swapped.
  "2:78:بِرُوحِ الْقُدُسِ": 87,
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function page(n: number, force: boolean): Promise<string> {
  const file = join(CACHE, `${n}.html`);
  if (!force && existsSync(file)) return readFileSync(file, "utf8");
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(asserajPageUrl(n), { headers: { "User-Agent": "mathani-pipeline" } });
    if (res.ok) {
      const html = await res.text();
      writeFileSync(file, html);
      await sleep(1000);
      return html;
    }
    if (attempt >= 4 || (res.status !== 429 && res.status < 500)) throw new Error(`HTTP ${res.status} for ${asserajPageUrl(n)}`);
    await sleep(3000 * attempt);
  }
}

if (import.meta.main) {
  const force = process.argv.includes("--force");
  mkdirSync(CACHE, { recursive: true });
  const metaFile = join(RAW_DIR, "quran-data.xml");
  if (!existsSync(metaFile)) throw new Error("Missing data/raw/quran-data.xml. Run: npm run data:download");
  const ayahCounts = [...readFileSync(metaFile, "utf8").matchAll(/<sura index="(\d+)" ayas="(\d+)"/g)].map((m) => Number(m[2]));

  const entries: GharibEntry[] = [];
  const problems: string[] = [];
  let surah = 0;
  let unnumbered = 0;
  // The source repeats a few lines (page 365: «صَاحِبَةً» 72:3 and «سَفِيهُنَا» 72:4): an entry with the
  // same ayah, word and meaning (final full stop aside) as an earlier one is dropped.
  const seen = new Set<string>();
  for (let n = 1; n <= ASSERAJ_PAGES; n++) {
    const r = parseAsserajPage(await page(n, force), surah);
    if (r.surah < surah) problems.push(`page ${n}: surah goes back from ${surah} to ${r.surah}`);
    surah = r.surah;
    unnumbered += r.unnumbered.length;
    for (const line of r.rejected) problems.push(`page ${n}: ${line}`);
    for (const e of r.entries) {
      const fix = AYAH_FIXES[`${e[0]}:${e[1]}:${e[2]}`];
      if (fix) e[1] = fix;
      const count = ayahCounts[e[0] - 1];
      const key = `${e[0]}:${e[1]}:${e[2]}:${e[3].replace(/\.$/, "")}`;
      if (!count || e[1] < 1 || e[1] > count) problems.push(`page ${n}: no ayah ${e[0]}:${e[1]} («${e[2]}»)`);
      else if (seen.has(key)) problems.push(`page ${n}: repeated ${e[0]}:${e[1]} «${e[2]}» (dropped)`);
      else {
        seen.add(key);
        entries.push(e);
      }
    }
  }

  const surahs = new Set(entries.map((e) => e[0]));
  const missing = ayahCounts.map((_, i) => i + 1).filter((s) => !surahs.has(s));
  if (missing.length) problems.push(`surahs without entries: ${missing.join(" ")}`);

  const out: AsserajFile = {
    source: {
      title: "السراج في بيان غريب القرآن",
      author: "محمد بن عبد العزيز الخضيري",
      edition: "الطبعة الأولى، ١٤٢٩هـ - ٢٠٠٨م",
      url: `https://shamela.ws/book/${ASSERAJ_BOOK}`,
      fetchedAt: new Date().toISOString().slice(0, 10),
    },
    entries,
  };
  // One entry per line: readable diffs when the file is refreshed or corrected by hand.
  const json = `{\n"source": ${JSON.stringify(out.source)},\n"entries": [\n${entries.map((e) => JSON.stringify(e)).join(",\n")}\n]\n}\n`;
  mkdirSync(join(ASSERAJ_FILE, ".."), { recursive: true });
  writeFileSync(ASSERAJ_FILE, json);

  const ayahs = new Set(entries.map((e) => `${e[0]}:${e[1]}`)).size;
  console.log(`asseraj: ${entries.length} entries in ${ayahs} ayahs of ${surahs.size} surahs (${unnumbered} unnumbered skipped)`);
  for (const p of problems) console.log(`  ${p}`);
}
