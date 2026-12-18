// The Quran text in six riwayat other than Hafs, from the King Fahd Complex's digital mushafs as
// Quran.ws publishes them (https://github.com/quran-ws/quran-text, CC BY 4.0; the text and fonts
// under the Complex's own terms). Each riwaya's words are put on the Hafs ayah they fall in, so the
// reader can show them ayah by ayah beside the Hafs text, with the words read differently marked.
//
// The files are downloaded by pipeline/download.ts into data/raw/riwayat/ (pinned to a commit, checked
// against their SHA-256) and read by pipeline/build-db.ts. The fonts are in src/fonts/, unmodified.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { RAW_DIR } from "./common.ts";

export const RIWAYAT_DIR = join(RAW_DIR, "riwayat");
export const RIWAYAT_REPO = "https://github.com/quran-ws/quran-text";
/** The commit the files are read from (2026-12): a new one must be checked like this one. */
export const RIWAYAT_COMMIT = "b2531d1d4066e48b77e5d5e1bdd773ba3e7ed800";

export interface RiwayaDef {
  key: string; // the file's key (data/mushaf/<key>.json)
  rawi: string; // the rawi's key in pipeline/qiraat.ts READERS
  name: string; // «ورش عن نافع»
  short: string; // «ورش»
  font: string; // src/fonts/<font>
  sha256: string; // of data/mushaf/<key>.json at RIWAYAT_COMMIT
}

/** Hafs (the reference the others are aligned to) and the six others, in the order of the readers. */
export const HAFS_FILE = { key: "hafs", sha256: "ceae055b6c9a46be1a5caaab0b2c365e5d4f78de771bd4718cb3f506b8d7a419" };
export const RIWAYAT: RiwayaDef[] = [
  { key: "qalun", rawi: "qalun", name: "قالون عن نافع", short: "قالون", font: "UthmanicQaloun-v-3.0.ttf", sha256: "e80d4523823332777bb7562127a5e526384c2d1d1623d5fb54153cd1184f48f1" },
  { key: "warsh", rawi: "warsh", name: "ورش عن نافع", short: "ورش", font: "UthmanicWarsh-v-3.0.ttf", sha256: "4304dfe9b74b618067ac11c19bc78fd2520c975a1e920d1c9611a5055f2bccd7" },
  { key: "bazzi", rawi: "bazzi", name: "البزي عن ابن كثير", short: "البزي", font: "UthmanicBazzi-v-3.0.ttf", sha256: "a5577304701089267a2cdec2e82d7dcb6e880f6280e9df9bcde80bfcde5f8e82" },
  { key: "duri", rawi: "duri-abu-amr", name: "الدوري عن أبي عمرو", short: "الدوري", font: "UthmanicDouri-V20.ttf", sha256: "4b70645b22d8ef275eacde7587370400fce8312f4ff54074f2d5b58311e9afcb" },
  { key: "susi", rawi: "susi", name: "السوسي عن أبي عمرو", short: "السوسي", font: "UthmanicSousi-v-3.0.ttf", sha256: "dd11ebdb7d36eb25962bca99260cef593f2401bf2ac0a1ac2ff7416b61042745" },
  { key: "shubah", rawi: "shuba", name: "شعبة عن عاصم", short: "شعبة", font: "UthmanicShubah-v-3.0.ttf", sha256: "f5fc82afaf1e478f4df6d2f2f94a9a00ef9927a525bb765491700b590ddac460" },
];

const fileUrl = (key: string) => `https://raw.githubusercontent.com/quran-ws/quran-text/${RIWAYAT_COMMIT}/data/mushaf/${key}.json`;
export const riwayaPath = (key: string) => join(RIWAYAT_DIR, `${key}.json`);
const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

/** Downloads the seven mushaf files that are missing (or all with force); throws on a wrong digest. */
export async function downloadRiwayat(force = false): Promise<string[]> {
  await mkdir(RIWAYAT_DIR, { recursive: true });
  const got: string[] = [];
  for (const { key, sha256: want } of [HAFS_FILE, ...RIWAYAT]) {
    if (!force) {
      try {
        if (sha256(await readFile(riwayaPath(key))) === want) continue;
      } catch {
        // not there yet
      }
    }
    const res = await fetch(fileUrl(key), { headers: { "User-Agent": "quran-sciences-app/0.1" } });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${fileUrl(key)}`);
    const body = new Uint8Array(await res.arrayBuffer());
    const digest = sha256(body);
    if (digest !== want) throw new Error(`riwayat: ${key}.json is ${digest}, expected ${want} (commit ${RIWAYAT_COMMIT})`);
    await writeFile(riwayaPath(key), body);
    got.push(key);
  }
  return got;
}

/** The part of a Quran.ws mushaf file (format quran-mushaf 1.0) that is used here. */
export interface Mushaf {
  mushaf: { key: string };
  numbering: { total: number; missing: number[]; written_joined: { position: number; numbers: [number, number] }[] };
  words: string[];
  surah_starts: number[];
  ayah_starts: number[];
  surahs: { number: number; ayah_count: number; first_ayah: number }[];
  marks: [position: number, type: number][];
  mark_types: { kind: string; side: "before" | "after"; sign: string }[];
}

export function readMushaf(key: string): Mushaf {
  return JSON.parse(readFileSync(riwayaPath(key), "utf8")) as Mushaf;
}

/** For each position in `words`, the first and last shared number it covers. */
export function numbersOf(m: Mushaf): [number, number][] {
  const missing = new Set(m.numbering.missing);
  const joined = new Map(m.numbering.written_joined.map((j) => [j.position, j.numbers]));
  const out: [number, number][] = [];
  let n = 1;
  for (let p = 0; p < m.words.length; p++) {
    while (missing.has(n)) n++;
    const run = joined.get(p);
    if (run) {
      if (run[0] !== n) throw new Error(`${m.mushaf.key}: position ${p} is number ${n}, its joined run starts at ${run[0]}`);
      out.push([run[0], run[1]]);
      n = run[1] + 1;
    } else out.push([n, n++]);
  }
  while (missing.has(n)) n++;
  if (n !== m.numbering.total + 1) throw new Error(`${m.mushaf.key}: ${m.words.length} words end at number ${n - 1}, not ${m.numbering.total}`);
  return out;
}

/** For each position, its surah and its ayah in this mushaf's own count (0: the unnumbered basmala). */
export function ayahsOf(m: Mushaf): [surah: number, ayah: number][] {
  const out: [number, number][] = [];
  let s = 0;
  let k = -1; // index in ayah_starts
  for (let p = 0; p < m.words.length; p++) {
    while (s < m.surah_starts.length - 1 && p >= m.surah_starts[s + 1]) s++;
    while (k < m.ayah_starts.length - 1 && p >= m.ayah_starts[k + 1]) k++;
    const surah = m.surahs[s];
    const ayah = k >= surah.first_ayah ? k - surah.first_ayah + 1 : 0;
    out.push([surah.number, ayah]);
  }
  return out;
}

/** The words with their marks put back as the printed mushaf writes them (a waqf sign after its word). */
export function withMarks(m: Mushaf): string[] {
  const words = [...m.words];
  for (const [p, t] of m.marks) {
    const { side, sign, kind } = m.mark_types[t];
    if (kind === "division") continue; // ۞, the hizb quarter: the reader marks quarters itself
    words[p] = side === "after" ? words[p] + sign : `${sign} ${words[p]}`;
  }
  return words;
}

/**
 * A word as it is read, for telling a reading from another riwaya's way of writing the same one: its
 * letters with their vowels, shadda and tanwin, but not the signs each riwaya's mushaf writes in its own
 * way (the sukun, which the North African mushafs leave out; the forms of hamzat al-wasl and of the alef
 * that carries a hamza; the shadda of a letter merged into it from the word before, and that of lam after
 * the article; where tanwin sits; the small madd, waqf and imala signs). What it keeps tells a vowel, a
 * letter, a hamza on waw or ya, a long vowel or a sila from another.
 */
export function readingKey(word: string): string {
  return word
    .normalize("NFC")
    .normalize("NFD")
    .replace(/\u064E\u06E2/g, "\u064B") // iqlab after tanwin: «رَجۡمَۢا»
    .replace(/\u064F\u06E2/g, "\u064C")
    .replace(/\u0650\u06ED/g, "\u064D")
    .replace(/ا([\u064B-\u0652]*)[\u0654\u0655]/g, "ا$1") // the hamza on an alef: written in many ways
    .replace(/[\u0654\u0655]/g, "ء") // on waw and ya: kept («يؤمنون», not «يومنون»)
    .replace(/\u06E5/g, "و") // small waw and ya: a long vowel
    .replace(/[\u06E6\u06E7]/g, "ي")
    .replace(/[\u0671\u0870-\u0887]/g, "ا") // hamzat al-wasl, and the alef forms of Arabic Extended-B
    .replace(/\u0670/g, "ا") // dagger alef
    .replace(/\u06D2/g, "ي")
    .replace(/\u08F0/g, "\u064B") // open tanwin
    .replace(/\u08F1/g, "\u064C")
    .replace(/\u08F2/g, "\u064D")
    .replace(/ا[\u064E-\u0650]/g, "ا")
    .replace(/[^\u0621-\u063A\u0641-\u064A\u064B-\u0651]/g, "") // letters, vowels, tanwin, shadda (no sukun)
    .replace(/^([وفبك]?)(ال|لل)[\u064E-\u0651]*(.[\u064B-\u0650]*)\u0651/, "$1$2$3") // «ٱلشَّمۡسُ»: the shadda after the article
    .replace(/^([وفبك]?)(ال|لل)[\u064E-\u0651]+/, "$1$2") // «ٱلَّذِينَ»
    .replace(/^([وف]?)ل\u0650ل[\u064E\u0651]+/, "$1ل\u0650ل") // «لِلَّهِ»
    .replace(/^(.[\u064B-\u0650]*)\u0651/, "$1") // a letter merged into from the word before («مِّن»)
    .replace(/([اى])\u064B/g, "\u064B$1") // tanwin before or after its alef
    .normalize("NFD");
}

/**
 * Whether two forms are the same reading. The opening letters of a surah («الٓمٓ», «كٓهيعٓصٓ») are
 * written without vowels in Hafs's mushaf and with them in others: those are compared by letters.
 */
export function sameReading(hafs: string, other: string): boolean {
  const [a, b] = [readingKey(hafs), readingKey(other)];
  if (a === b) return true;
  const letters = (k: string) => k.replace(/[\u064B-\u0651]/g, "");
  return hafs !== "" && !/[\u064B-\u0650]/.test(a) && letters(a) === letters(b);
}

/**
 * One Hafs ayah as a riwaya writes it: its words (with their waqf signs), where an ayah of the riwaya
 * ends among them (`ends`: word index and the riwaya's ayah number), and the words read differently
 * from Hafs (`diffs`: word index and the Hafs words in their place).
 */
export interface RiwayaAyah {
  surah: number;
  ayah: number; // Hafs
  words: string[];
  ends: [word: number, ayah: number][];
  diffs: [word: number, hafs: string][];
}

/**
 * The riwaya's words on the Hafs ayahs they fall in: a word goes with the Hafs ayah of the first
 * number it covers (or, for one that Hafs does not have, of the word before). In order, every Hafs
 * ayah once.
 */
export function alignRiwaya(hafs: Mushaf, riwaya: Mushaf): RiwayaAyah[] {
  const hafsNumbers = numbersOf(hafs);
  const hafsAyahs = ayahsOf(hafs);
  const hafsAt = new Map<number, number>(); // number -> Hafs position
  hafsNumbers.forEach(([a, b], p) => {
    for (let n = a; n <= b; n++) hafsAt.set(n, p);
  });
  const numbers = numbersOf(riwaya);
  const own = ayahsOf(riwaya);
  const words = withMarks(riwaya);
  const out: RiwayaAyah[] = [];
  let current: RiwayaAyah | undefined;
  let lastHafs = 0;
  for (let p = 0; p < words.length; p++) {
    const [first, last] = numbers[p];
    const hafsPositions: number[] = [];
    for (let n = first; n <= last; n++) {
      const h = hafsAt.get(n);
      if (h !== undefined && !hafsPositions.includes(h)) hafsPositions.push(h);
    }
    const at = hafsPositions.length ? hafsPositions[0] : lastHafs;
    lastHafs = at;
    const [surah, ayah] = hafsAyahs[at];
    if (!current || current.surah !== surah || current.ayah !== ayah) {
      if (current && (surah < current.surah || (surah === current.surah && ayah <= current.ayah))) {
        throw new Error(`${riwaya.mushaf.key}: word ${p} goes back from ${current.surah}:${current.ayah} to ${surah}:${ayah}`);
      }
      current = { surah, ayah, words: [], ends: [], diffs: [] };
      out.push(current);
    }
    const i = current.words.length;
    current.words.push(words[p]);
    const hafsForm = hafsPositions.map((h) => hafs.words[h]).join(" ");
    if (!sameReading(hafsForm.replace(/ /g, ""), riwaya.words[p])) current.diffs.push([i, hafsForm]);
    const [oSurah, oAyah] = own[p];
    const next = own[p + 1];
    if (oAyah > 0 && (!next || next[0] !== oSurah || next[1] !== oAyah)) current.ends.push([i, oAyah]);
  }
  return out;
}
