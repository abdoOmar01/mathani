// Downloads raw source data into data/raw/. Safe to re-run: existing files are skipped.
// Usage: node pipeline/download.ts [--force]
import { mkdir, writeFile, access } from "node:fs/promises";
import { join } from "node:path";
import { RAW_DIR, TAFSIRS } from "./common.ts";

const force = process.argv.includes("--force");

const TANZIL_FILES: Record<string, string> = {
  "quran-data.xml": "https://tanzil.net/res/text/metadata/quran-data.xml",
  "quran-uthmani.txt":
    "https://tanzil.net/pub/download/index.php?marks=true&sajdah=true&rub=false&tatweel=true&quranType=uthmani&outType=txt-2&agree=true",
  "quran-simple-clean.txt":
    "https://tanzil.net/pub/download/index.php?marks=false&sajdah=false&rub=false&tatweel=false&quranType=simple-clean&outType=txt-2&agree=true",
};

async function exists(p: string) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchText(url: string, attempt = 1): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": "quran-sciences-app/0.1" } });
  if (res.ok) return res.text();
  if (attempt < 4 && (res.status === 429 || res.status >= 500)) {
    await sleep(2000 * attempt);
    return fetchText(url, attempt + 1);
  }
  throw new Error(`HTTP ${res.status} for ${url}`);
}

async function save(path: string, url: string) {
  if (!force && (await exists(path))) return false;
  const body = await fetchText(url);
  await writeFile(path, body, "utf8");
  return true;
}

await mkdir(RAW_DIR, { recursive: true });

for (const [name, url] of Object.entries(TANZIL_FILES)) {
  const got = await save(join(RAW_DIR, name), url);
  console.log(`${got ? "downloaded" : "cached    "} ${name}`);
}

for (const t of TAFSIRS) {
  const dir = join(RAW_DIR, "tafsir", t.slug);
  await mkdir(dir, { recursive: true });
  let fetched = 0;
  for (let surah = 1; surah <= 114; surah++) {
    const url = `https://api.quran.com/api/v4/tafsirs/${t.quranComId}/by_chapter/${surah}?per_page=300&page=1`;
    if (await save(join(dir, `${surah}.json`), url)) {
      fetched++;
      await sleep(250); // be polite to the API
    }
  }
  console.log(`tafsir ${t.slug}: fetched ${fetched}, cached ${114 - fetched}`);
}
