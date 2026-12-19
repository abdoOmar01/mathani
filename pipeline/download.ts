// Downloads the Tanzil Quran text and metadata, the Madinah mushaf line layout
// (pipeline/layout.ts), the tajweed rules (pipeline/tajweed.ts) and the text in other riwayat
// (pipeline/riwayat.ts) into data/raw/. Safe to re-run: existing files are skipped.
// (Tafsirs come from Quran Foundation Content Sync instead: pipeline/qf-sync.ts.)
// Usage: node pipeline/download.ts [--force]
import { mkdir, writeFile, access } from "node:fs/promises";
import { join } from "node:path";
import { LAYOUT_FILE, RAW_DIR } from "./common.ts";
import { downloadLayout, saveLayout } from "./layout.ts";
import { QUNBUL_COMMIT, RIWAYAT_COMMIT, downloadRiwayat } from "./riwayat.ts";
import { downloadTajweed, saveTajweed, tajweedOutdated } from "./tajweed.ts";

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


// The layout is aligned word by word to the Tanzil text, so refetch it whenever that text is.
if (force || !(await exists(LAYOUT_FILE))) {
  saveLayout(await downloadLayout());
  console.log("downloaded mushaf-layout.json (604 pages)");
} else {
  console.log("cached     mushaf-layout.json");
}

// Also aligned to the Tanzil text word by word.
if (force || tajweedOutdated()) {
  const t = await downloadTajweed();
  saveTajweed(t);
  const n = Object.values(t.ayahs).reduce((sum, m) => sum + m.length, 0);
  console.log(`downloaded tajweed.json (${n} rule places)`);
} else {
  console.log("cached     tajweed.json");
}

// Pinned to a commit and checked against SHA-256, so a file is fetched again only if it changed.
const riwayat = await downloadRiwayat(force);
console.log(`${riwayat.length ? "downloaded" : "cached    "} riwayat/ (quran-ws/quran-text ${RIWAYAT_COMMIT.slice(0, 7)}, Qunbul: thetruetruth/quran-data-kfgqpc ${QUNBUL_COMMIT.slice(0, 7)})${riwayat.length ? `: ${riwayat.join(", ")}` : ""}`);
