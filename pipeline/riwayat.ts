// The Quran text in seven riwayat other than Hafs, from the King Fahd Complex's digital mushafs:
// - six as Quran.ws publishes them (https://github.com/quran-ws/quran-text, CC BY 4.0; the text and
//   fonts under the Complex's own terms), each with its pages and lines;
// - Qunbul's, as the Complex released it (KFGQPC Qumbul Uthmanic Data v0.7, from
//   https://github.com/thetruetruth/quran-data-kfgqpc), ayah by ayah. Its pages and lines are al-Bazzi's
//   (the two print the same mushaf of Ibn Kathir's reading, ayah for ayah on the same lines), so its
//   words are put on al-Bazzi's (qunbulMushaf).
// Each riwaya's words are put on the Hafs ayah and words they fall in (alignWords), so the reader can
// show a riwaya's own mushaf, page by page, with the words read differently from Hafs marked, and go
// from any place in one to the same place in the other.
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
  sha256: string; // of its file at its commit
  /** Where the file is from: Quran.ws (data/mushaf/<key>.json) unless it is Qunbul's. */
  from?: "kfgqpc";
  /**
   * Not a mushaf the reader offers (it has no recitation): its text is only compared with the others',
   * in «القراءات» and to check the qira'at book against (pipeline/qiraat-audit.ts).
   */
  compared?: true;
}

/** Hafs (the reference the others are aligned to) and the seven others: those the reader offers, in its order, then the rest. */
export const HAFS_FILE = { key: "hafs", sha256: "ceae055b6c9a46be1a5caaab0b2c365e5d4f78de771bd4718cb3f506b8d7a419" };
export const RIWAYAT: RiwayaDef[] = [
  { key: "warsh", rawi: "warsh", name: "ورش عن نافع", short: "ورش", font: "UthmanicWarsh-v-3.0.ttf", sha256: "4304dfe9b74b618067ac11c19bc78fd2520c975a1e920d1c9611a5055f2bccd7" },
  { key: "qalun", rawi: "qalun", name: "قالون عن نافع", short: "قالون", font: "UthmanicQaloun-v-3.0.ttf", sha256: "e80d4523823332777bb7562127a5e526384c2d1d1623d5fb54153cd1184f48f1" },
  { key: "duri", rawi: "duri-abu-amr", name: "الدوري عن أبي عمرو", short: "الدوري", font: "UthmanicDouri-V20.ttf", sha256: "4b70645b22d8ef275eacde7587370400fce8312f4ff54074f2d5b58311e9afcb" },
  { key: "bazzi", rawi: "bazzi", name: "البزي عن ابن كثير", short: "البزي", font: "UthmanicBazzi-v-3.0.ttf", sha256: "a5577304701089267a2cdec2e82d7dcb6e880f6280e9df9bcde80bfcde5f8e82", compared: true },
  { key: "qunbul", rawi: "qunbul", name: "قنبل عن ابن كثير", short: "قنبل", font: "qumbul.7.ttf", sha256: "3a0377bd943def12711b15cc71a65214fb902a5df70240b87df13c7b516a7888", from: "kfgqpc", compared: true },
  { key: "susi", rawi: "susi", name: "السوسي عن أبي عمرو", short: "السوسي", font: "UthmanicSousi-v-3.0.ttf", sha256: "dd11ebdb7d36eb25962bca99260cef593f2401bf2ac0a1ac2ff7416b61042745", compared: true },
  { key: "shubah", rawi: "shuba", name: "شعبة عن عاصم", short: "شعبة", font: "UthmanicShubah-v-3.0.ttf", sha256: "f5fc82afaf1e478f4df6d2f2f94a9a00ef9927a525bb765491700b590ddac460", compared: true },
];

export const QUNBUL_REPO = "https://github.com/thetruetruth/quran-data-kfgqpc";
/** The commit Qunbul's data is read from (2021-08, KFGQPC Qumbul Uthmanic Data v0.7). */
export const QUNBUL_COMMIT = "281dbbe8eed1370daa5a023b6cd81655cbfd6473";

const fileUrl = (key: string, from?: "kfgqpc") =>
  from === "kfgqpc"
    ? `https://raw.githubusercontent.com/thetruetruth/quran-data-kfgqpc/${QUNBUL_COMMIT}/qumbul/data/QumbulData_v07.json`
    : `https://raw.githubusercontent.com/quran-ws/quran-text/${RIWAYAT_COMMIT}/data/mushaf/${key}.json`;
export const riwayaPath = (key: string) => join(RIWAYAT_DIR, `${key}.json`);
const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

/** Downloads the mushaf files that are missing (or all with force); throws on a wrong digest. */
export async function downloadRiwayat(force = false): Promise<string[]> {
  await mkdir(RIWAYAT_DIR, { recursive: true });
  const got: string[] = [];
  for (const { key, sha256: want, from } of [HAFS_FILE, ...RIWAYAT] as Pick<RiwayaDef, "key" | "sha256" | "from">[]) {
    if (!force) {
      try {
        if (sha256(await readFile(riwayaPath(key))) === want) continue;
      } catch {
        // not there yet
      }
    }
    const url = fileUrl(key, from);
    const res = await fetch(url, { headers: { "User-Agent": "quran-sciences-app/0.1" } });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const body = new Uint8Array(await res.arrayBuffer());
    const digest = sha256(body);
    if (digest !== want) throw new Error(`riwayat: ${url} is ${digest}, expected ${want}`);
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
  // The printed pages and lines (by the position of their first word), and the divisions: juz, hizb,
  // and the hizb's quarters or eighths. Optional (tests' tiny mushafs have none; al-Bazzi's file has
  // no divisions).
  page_starts?: number[];
  line_starts?: number[];
  juz_starts?: number[];
  hizb_starts?: number[];
  rubu_al_hizb_starts?: number[];
  thumn_starts?: number[];
}

/**
 * Slips in a release's text, set right by hand: a mark missing where every reader reads it, found by
 * checking each hamzat al-wasl's sign against the vowel before it and each word read differently from
 * Hafs for a letter left without its vowel (the rest are the prints' own conventions: Qalun's and
 * Warsh's «ٱلذِينَ» with no shadda, al-Susi's idgham into the basmala…). Each names the word it
 * replaces, so a release that changes it stops the build here instead of being changed blindly.
 */
export const TEXT_FIXES: { riwaya: string; position: number; from: string; to: string; why: string }[] = [
  {
    riwaya: "susi",
    position: 33276,
    from: "\u0645\u0651\u0650\u0646", // مِّن, the shadda before the kasra as the release writes it
    to: "\u0645\u0651\u0650\u0646\u064E",
    why: "14:36 «مِّنَ ٱلنَّاسِ»: the nun's fatha before hamzat al-wasl is missing; the release has it in the other 692 «مِنَ ٱل…», and al-Duri's (Abu Amr's other rawi) has it here",
  },
];

/** The words of a mushaf with TEXT_FIXES applied; throws if a fix no longer finds its word. */
export function applyTextFixes(m: Mushaf): Mushaf {
  const fixes = TEXT_FIXES.filter((f) => f.riwaya === m.mushaf.key);
  if (!fixes.length) return m;
  const words = [...m.words];
  for (const f of fixes) {
    if (words[f.position] !== f.from) throw new Error(`${f.riwaya}: word ${f.position} is «${words[f.position]}», not «${f.from}»: check TEXT_FIXES against this release`);
    words[f.position] = f.to;
  }
  return { ...m, words };
}

export function readMushaf(key: string): Mushaf {
  if (key === "qunbul") {
    const rows = JSON.parse(readFileSync(riwayaPath(key), "utf8")) as QunbulRow[];
    return qunbulMushaf(readMushaf("bazzi"), rows);
  }
  return applyTextFixes(JSON.parse(readFileSync(riwayaPath(key), "utf8")) as Mushaf);
}

/** One ayah of KFGQPC's Qumbul data (the fields used here). */
export interface QunbulRow {
  sura_no: number;
  aya_no: number;
  aya_text: string; // its words, with the waqf signs on them, then its number (and ۞ before a quarter)
}

/** The letters of a word, for finding where two ways of splitting an ayah into words meet. */
const letters = (w: string) =>
  w
    .normalize("NFD")
    .replace(/[\u0671\u0870-\u0887]/g, "ا")
    .replace(/[\u0654\u0655]/g, "ء")
    .replace(/[^\u0621-\u063A\u0641-\u064A]/g, "");

/**
 * Qunbul's mushaf, on al-Bazzi's: the same pages, lines, ayahs and word numbers, with Qunbul's words.
 * The two split three ayahs into words differently («أَوۡ أَمِنَ», «مَالِيَ», «أَوَ ءَابَآؤُنَا»): there,
 * the words are matched by their letters, and a word of one covering two of the other takes both numbers.
 */
export function qunbulMushaf(bazzi: Mushaf, rows: QunbulRow[]): Mushaf {
  const numbers = numbersOf(bazzi);
  const own = ayahsOf(bazzi);
  const byAyah = new Map<string, number[]>(); // "s:a" -> al-Bazzi's positions
  own.forEach(([s, a], p) => {
    const k = `${s}:${a}`;
    const list = byAyah.get(k);
    if (list) list.push(p);
    else byAyah.set(k, [p]);
  });
  if (rows.length !== bazzi.ayah_starts.length) throw new Error(`qunbul: ${rows.length} ayahs, al-Bazzi has ${bazzi.ayah_starts.length}`);
  const words: string[] = [];
  const joined: { position: number; numbers: [number, number] }[] = [];
  const at = new Map<number, number>(); // al-Bazzi's position where a group starts -> Qunbul's
  for (const row of rows) {
    const tokens = row.aya_text.split(/[\s\u00A0]+/).filter((t) => t && t !== "۞" && !/^[\u0660-\u0669]+$/.test(t));
    const ps = byAyah.get(`${row.sura_no}:${row.aya_no}`);
    if (!ps) throw new Error(`qunbul: ${row.sura_no}:${row.aya_no} is not an ayah of al-Bazzi's`);
    if (tokens.length === ps.length) {
      ps.forEach((p, k) => {
        at.set(p, words.length);
        if (numbers[p][0] !== numbers[p][1]) joined.push({ position: words.length, numbers: numbers[p] });
        words.push(tokens[k]);
      });
      continue;
    }
    let i = 0;
    let j = 0;
    while (i < ps.length && j < tokens.length) {
      const gi: number[] = [ps[i]];
      const gj: string[] = [tokens[j]];
      let lb = letters(bazzi.words[ps[i]]).length;
      let lq = letters(tokens[j]).length;
      while (lb !== lq) {
        if (lb < lq && i + 1 < ps.length) {
          gi.push(ps[++i]);
          lb += letters(bazzi.words[ps[i]]).length;
        } else if (lq < lb && j + 1 < tokens.length) {
          gj.push(tokens[++j]);
          lq += letters(tokens[j]).length;
        } else throw new Error(`qunbul: ${row.sura_no}:${row.aya_no}: cannot match «${gj.join(" ")}» to «${gi.map((p) => bazzi.words[p]).join(" ")}»`);
      }
      const [first, last] = [numbers[gi[0]][0], numbers[gi.at(-1)!][1]];
      at.set(gi[0], words.length);
      if (gj.length > 1 && gj.length === last - first + 1) words.push(...gj);
      else {
        // One number for two words (al-Bazzi's «أَوۡأَمِنَ»): one word, as al-Bazzi's.
        if (first !== last) joined.push({ position: words.length, numbers: [first, last] });
        words.push(gj.join(" "));
      }
      i++;
      j++;
    }
    if (i !== ps.length || j !== tokens.length) throw new Error(`qunbul: ${row.sura_no}:${row.aya_no} has words left over`);
  }
  const map = (starts: number[] | undefined) =>
    starts?.map((p) => {
      const q = at.get(p);
      if (q === undefined) throw new Error(`qunbul: al-Bazzi's position ${p} starts a line inside a word Qunbul writes otherwise`);
      return q;
    });
  return {
    ...bazzi,
    mushaf: { key: "qunbul" },
    numbering: { ...bazzi.numbering, written_joined: joined },
    words,
    surah_starts: map(bazzi.surah_starts)!,
    ayah_starts: map(bazzi.ayah_starts)!,
    page_starts: map(bazzi.page_starts),
    line_starts: map(bazzi.line_starts),
    marks: [], // its waqf and sajda signs are on its words
  };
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
 * The words as read, for comparing: a word with Hafs's sakt («مَّرۡقَدِنَاۜ», «مَنۡۜ رَاقٖ»), which his
 * mushaf marks in the marks' layer (and Qunbul's on the word), ends with ۜ. Not before a word that starts
 * with the letter it ends with («مَالِيَهۡۜ هَلَكَ»): there every rawi has sakt or idgham, and each mushaf
 * prints one of the two.
 */
export function withSakt(m: Mushaf): string[] {
  const t = m.mark_types.findIndex((x) => x.sign === "\u06DC");
  const marked = new Set(m.marks.filter(([, k]) => k === t).map(([p]) => p));
  const letters = (w: string) => w.normalize("NFD").replace(/[^\u0621-\u064A]/g, "");
  return m.words.map((w, p) => {
    const bare = w.replace(/(?<![\u0635][\u064B-\u0652]?)\u06DC/g, "");
    const sakt = marked.has(p) || bare !== w;
    const next = m.words[p + 1];
    return sakt && !(next && letters(next)[0] === letters(bare).at(-1)) ? bare + "\u06DC" : bare;
  });
}

/**
 * A word as it is read, for telling a reading from another riwaya's way of writing the same one: its
 * letters with their vowels, shadda and tanwin, but not the signs each riwaya's mushaf writes in its own
 * way (the sukun, which the North African mushafs leave out; the forms of hamzat al-wasl and of the alef
 * that carries a hamza; the shadda of a letter merged into it from the word before, and that of lam after
 * the article; where tanwin sits; the small madd, waqf and imala signs). What it keeps tells a vowel, a
 * letter, a hamza on waw or ya, a long vowel or a sila from another.
 */
export function readingKey(word: string, before?: string): string {
  const key = word
    .replace(/[\u08F0\u0657]/g, "\u064B") // open tanwin (Quran.ws's; and Qunbul's file, in the older code points),
    .replace(/[\u08F1\u065E]/g, "\u064C") // first, so that NFD puts it in its place among the marks
    .replace(/[\u08F2\u0656]/g, "\u064D")
    // The alef, which each font writes in its own way; what a form stands for is read before NFD, which
    // would reorder the marks. A hamza eased (tashil) or changed (ibdal) becomes ػ: Quran.ws's alef forms
    // with a round dot; an alef with ۬ or ۪ right on it, or with ۟ at the start of a word or after a hamza,
    // in al-Duri's and Qunbul's fonts («اَ۬لَا», «اِ۪لَىٰ», «ا۟لَ», «أَ۟نَّكُمُۥ», «أَٰ۟نَّكَ»).
    .replace(/\u0623([\u064E-\u0650])(\u0670?)\u06DF/g, "\u0621$1$2\u063B")
    .replace(/^((?:[وفبكل][\u064E\u0650]?)?)\u0627\u06DF[\u064E-\u0650]?/, "$1\u063B")
    // Hamzat al-wasl: ٱ; Quran.ws's alef forms with ۬, ٜ or ࢈ (al-Susi's also bare, «وَࡱلَّذِينَ»; ࡸ with
    // a vowel, «ࡸَذۡكُرُواْ»); al-Duri's alef with its vowel, then ۬, ۪ or ۟ («اَ۬لۡ», «اِ۟سۡجُدُواْ»).
    .replace(/^((?:[وفبكل][\u064E\u0650]?)?)\u0627[\u064E-\u0650][\u06DF\u06EA\u06EC]/, "$1\u0671")
    .replace(/[\u0870-\u0875\u0878][\u06EC\u065C\u0888]|[\u0871\u0872\u0875]|\u0878[\u064E-\u0650]/g, "\u0671")
    .replace(/\u0627[\u06EA\u06EC]|[\u0876-\u087D\u0887]/g, "\u063B")
    .replace(/\u0649[\u065C\u06EA]/g, "\u063B") // on a ya: «أَىٜمَّةَ», «أَٰى۪ذَا» (the second hamza eased)
    // Warsh's and Qalun's hamza with its vowel on the alef: «ࡰنتَ», «ࡳوۡلَٰٓئِكَ», «ࡴلَىٰ» (after naql).
    .replace(/\u0870/g, "\u0623\u064E")
    .replace(/\u0873/g, "\u0623\u064F")
    .replace(/\u0874/g, "\u0625\u0650")
    .replace(/\u0627[\u0652\u06E1\u06DF]/g, "") // an alef never read: «قَالُوا۟», «قَالُواْ», Qunbul's «لَاْ أُقۡسِمُ»
    .replace(/\u0635([\u064B-\u0652]?)\u06DC/g, "\u0633$1") // «صۜ»: a sad read as sin («وَيَبۡصُۜطُ», Qunbul's «صِۜرَٰطَ»)
    .replace(/\u0640?\u06E8/g, "\u0646") // a small nun, a nun read: «نُـۨجِي» («نُنجِي»)
    .replace(/\u08C9/g, "\u06E6") // Quran.ws's small ya: «ءَاتَيٰنِࣉَ» («ءَاتَىٰنِۦَ»)
    .replace(/\u0626([\u064B-\u0650]?)\u06D2(?=[^\u0621-\u064A]*$)/, "\u0626$1") // Qalun's ya, the hamza's seat at the end: «ٱلسَّيِّئِے» («ٱلسَّيِّئِ»)
    .normalize("NFD")
    .replace(/([\u064E-\u0650])(\u0651?)[\u06E2\u06ED]/g, (_, v: string, sh: string) => String.fromCharCode(v.charCodeAt(0) - 3) + sh) // iqlab after tanwin: «رَجۡمَۢا», «غَمَّۢا»
    .replace(/^((?:[وفبكل][\u064E\u0650]?)?)ا\u0670/, "$1ء\u064Eا") // Warsh's «اٰمَنَ»: the hamza, left to the colours of print
    .replace(/ي\u0670/g, "ى\u0670") // Qalun's «فَسَوَّيٰهُنَّ»: the alef written on a ya
    .replace(/\u0640([\u064B-\u0652\u065C\u0670]*)[\u0654\u0655]/g, "ء$1") // a hamza on a tatweel, with its vowel: «شَيۡـࣰٔا» (an imala dot or an alef sorts before it: «وَنَـٜٔا», «خَطِيٓـَٰٔتِهِمۡ»)
    .replace(/ا([\u064B-\u0652\u0670]*)[\u0654\u0655]/g, "ء$1") // the hamza on an alef (and the alef of idkhal after it, «أَٰئِذَا»): a hamza («يَأۡجُوجَ», not «يَاجُوجَ»), with its vowel («أَن», not «إِن»)
    .replace(/([\u064B-\u0652]*)[\u0654\u0655]/g, "ء$1") // on waw and ya: kept («يؤمنون», not «يومنون»), its vowel after it
    .replace(/\u06E5/g, "و") // small waw and ya: a long vowel
    .replace(/[\u06E6\u06E7]/g, "ي")
    .replace(/[\u0671\u0870-\u0887]/g, "ا") // hamzat al-wasl, and the alef forms of Arabic Extended-B
    .replace(/\u0670/g, "ا") // dagger alef
    .replace(/\u06D2/g, "ي")
    .replace(/ا[\u064E-\u0650]/g, "ا")
    .replace(/\u063B[\u064B-\u0652]*/g, "\u063B") // the eased hamza, whatever vowel each font draws with it
    .replace(/[^\u0621-\u063B\u0641-\u064A\u064B-\u0651\u06E0\u06DC]/g, "") // letters, vowels, tanwin, shadda (no sukun), sakt (see withSakt)
    .replace(/(?<!ا)\u06E0/g, "") // and ۠ on an alef: read in waqf only («أَنَا۠»)
    .replace(/^(.[\u064B-\u0650]*)\u0651/, (m, first: string) => (before !== undefined && !mergesInto(before, first[0]) ? m : first)) // a letter merged into from the word before («مِّن», «لِّلَّذِينَ»)
    .replace(/^((?:[وفبك][\u064E\u0650]?)?)(ال|لل)[\u064E-\u0651]*(.[\u064B-\u0650]*)\u0651/, "$1$2$3") // «ٱلشَّمۡسُ»: the shadda after the article
    .replace(/^((?:[وفبك][\u064E\u0650]?)?)(ال|لل)[\u064E-\u0651]+/, "$1$2") // «وَٱلَّذِينَ»
    .replace(/^((?:[وف]\u064E?)?)ل([\u064E\u0650])ل[\u064E\u0651]+/, "$1ل$2ل") // «لِلَّهِ», «لِلَّذِينَ», «لَلَّذِينَ»
    .replace(/([اى])\u064B/g, "\u064B$1") // tanwin before or after its alef
    .normalize("NFD");
  return key;
}

/**
 * Whether the end of `before` (a word) can merge into a word starting with `letter`, so that the
 * shadda on that letter is the merging (idgham), not the word's own: a letter without a vowel or
 * sukun mark (all of them, for al-Susi's idgham kabir), but a nun only into ي ر م ل و ن; a tanwin into
 * those too. After a vowel, a long vowel or a sukun, nothing merges: al-Bazzi's «وَلَآ تَّعَاوَنُواْ»,
 * «إِذۡ تَّلَقَّوۡنَهُۥ», «وَإِن تَّوَلَّوۡاْ» (a nun hidden, not merged).
 */
export function mergesInto(before: string, letter: string): boolean {
  const end = before
    .normalize("NFD")
    .replace(/[\u0608\u0653\u06D6-\u06DC\u06DE\u06E9\u08CC\s]+$/u, "") // pause marks, the madd sign
    .replace(/[\u0627\u0649\u0670][\u0652\u06DF\u06E1]?$/, ""); // a final alef: «وَلَا», «تَوَلَّوۡاْ», after a tanwin «هُدࣰى»
  const marks = end.match(/[\u064B-\u0652\u0656\u0657\u065E\u06E1\u06E2\u06ED\u08F0-\u08F2]*$/)![0];
  const last = end.slice(0, end.length - marks.length).at(-1) ?? "";
  const tanwin = /[\u064B-\u064D\u0656\u0657\u065E\u08F0-\u08F2]/.test(marks);
  // (The letter's own shadda goes with a tanwin: «عَدُوࣰّا لِّجِبۡرِيلَ».)
  if (tanwin || last === "\u0646") return !marks.replace(/[\u064B-\u064D\u0656\u0657\u065E\u08F0-\u08F2\u06E2\u06ED]/g, "").replace(tanwin ? /\u0651/g : /$^/, "") && "يرملون".includes(letter);
  return marks === "";
}

/**
 * Whether two forms are the same reading. The opening letters of a surah («الٓمٓ», «كٓهيعٓصٓ») are
 * written without vowels in Hafs's mushaf and with them in others: those are compared by letters.
 */
export function sameReading(hafs: string, other: string, hafsBefore?: string, otherBefore?: string): boolean {
  const [a, b] = [readingKey(hafs, hafsBefore), readingKey(other, otherBefore)];
  if (a === b) return true;
  // An alef read in waqf only («أَنَا۠») against one written bare, which may be read so too: Qalun's font
  // writes «أَنَا» so wherever it is. Against an alef with a madd sign, read in wasl too (Warsh's «أَنَآ
  // أُحۡيِۦ»), it differs.
  const waqfAlef = /ا\u06E0/g;
  if ((waqfAlef.test(a) || waqfAlef.test(b)) && a.replace(waqfAlef, "ا") === b.replace(waqfAlef, "ا")) {
    const bare = /\u06E0/.test(a) ? other : hafs;
    return !/\u0627\u0653/.test(bare.normalize("NFC").replace(/\u0622/g, "\u0627\u0653"));
  }
  const letters = (k: string) => k.replace(/[\u064B-\u0651]/g, "").replace(/ء/g, "ا"); // «أَلَٓمِّٓ»: the alef, with its hamza
  return hafs !== "" && !/[\u064B-\u0650]/.test(a) && letters(a) === letters(b);
}

/**
 * One word of a riwaya, with where it falls in Hafs: its own ayah (0: the unnumbered basmala) and
 * whether that ayah ends on it (`end`: the number, else 0); the Hafs ayah it goes with and the Hafs
 * words it covers in it (indexes in Hafs's mushaf file, from–to; none for a word Hafs does not have);
 * and the Hafs words in its place when it is read differently (`hafs`: "" for a word Hafs does not
 * have; null when it is read as Hafs reads it).
 */
export interface RiwayaWord {
  text: string; // with its waqf sign
  surah: number;
  ayah: number;
  end: number;
  hafsAyah: number;
  hafsFrom: number; // -1: Hafs does not have this word
  hafsTo: number;
  hafs: string | null;
}

/**
 * The riwaya's words on the Hafs ayahs and words they fall in: a word goes with the Hafs ayah of the
 * first number it covers (or, for one that Hafs does not have, of the word before), in order.
 */
export function alignWords(hafs: Mushaf, riwaya: Mushaf): RiwayaWord[] {
  const hafsNumbers = numbersOf(hafs);
  const hafsAyahs = ayahsOf(hafs);
  const hafsAt = new Map<number, number>(); // number -> Hafs position
  hafsNumbers.forEach(([a, b], p) => {
    for (let n = a; n <= b; n++) hafsAt.set(n, p);
  });
  // The index of each Hafs position in its ayah.
  const hafsIndex: number[] = [];
  hafsAyahs.forEach(([s, a], p) => {
    const prev = hafsAyahs[p - 1];
    hafsIndex.push(prev && prev[0] === s && prev[1] === a ? hafsIndex[p - 1] + 1 : 0);
  });
  const numbers = numbersOf(riwaya);
  const [hafsWords, riwayaWords] = [withSakt(hafs), withSakt(riwaya)];
  // The Hafs words the riwaya does not have (al-Madaniyyan's «فَإِنَّ ٱللَّهَ ٱلۡغَنِيُّ», 57:24): each
  // goes with the riwaya's next word in its ayah, which is then read differently.
  const covered = new Set<number>();
  for (const [a, b] of numbers) for (let n = a; n <= b; n++) if (hafsAt.has(n)) covered.add(hafsAt.get(n)!);
  const own = ayahsOf(riwaya);
  const words = withMarks(riwaya);
  const out: RiwayaWord[] = [];
  let lastHafs = 0;
  for (let p = 0; p < words.length; p++) {
    const [first, last] = numbers[p];
    const hafsPositions: number[] = [];
    for (let n = first; n <= last; n++) {
      const h = hafsAt.get(n);
      if (h !== undefined && !hafsPositions.includes(h)) hafsPositions.push(h);
    }
    while (hafsPositions.length && hafsPositions[0] > 0 && !covered.has(hafsPositions[0] - 1)) {
      const h = hafsPositions[0] - 1;
      if (hafsAyahs[h][0] !== hafsAyahs[h + 1][0] || hafsAyahs[h][1] !== hafsAyahs[h + 1][1]) break;
      hafsPositions.unshift(h);
      covered.add(h);
    }
    const at = hafsPositions.length ? hafsPositions[0] : lastHafs;
    lastHafs = at;
    const [surah, ayah] = hafsAyahs[at];
    const prev = out.at(-1);
    if (prev && (surah < prev.surah || (surah === prev.surah && ayah < prev.hafsAyah))) {
      throw new Error(`${riwaya.mushaf.key}: word ${p} goes back from ${prev.surah}:${prev.hafsAyah} to ${surah}:${ayah}`);
    }
    // The Hafs words it covers, in the same ayah (a word never spans two Hafs ayahs).
    const inAyah = hafsPositions.filter((h) => hafsAyahs[h][0] === surah && hafsAyahs[h][1] === ayah);
    const hafsForm = hafsPositions.map((h) => hafsWords[h]).join(" ");
    const [oSurah, oAyah] = own[p];
    const next = own[p + 1];
    out.push({
      text: words[p],
      surah,
      ayah: oAyah,
      end: oAyah > 0 && (!next || next[0] !== oSurah || next[1] !== oAyah) ? oAyah : 0,
      hafsAyah: ayah,
      hafsFrom: inAyah.length ? hafsIndex[inAyah[0]] : -1,
      hafsTo: inAyah.length ? hafsIndex[inAyah.at(-1)!] : -1,
      // (With the word before each: a shadda that starts a word may be the merging into it.)
      hafs: sameReading(hafsForm.replace(/ /g, ""), riwayaWords[p], hafsWords[hafsPositions[0] - 1], riwayaWords[p - 1]) ? null : hafsForm,
    });
    if (oSurah !== surah) throw new Error(`${riwaya.mushaf.key}: word ${p} is in surah ${oSurah}, its Hafs word in ${surah}`);
  }
  return out;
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

/** The riwaya's words grouped by the Hafs ayah they fall in: in order, every Hafs ayah once. */
export function alignRiwaya(hafs: Mushaf, riwaya: Mushaf, words = alignWords(hafs, riwaya)): RiwayaAyah[] {
  const out: RiwayaAyah[] = [];
  let current: RiwayaAyah | undefined;
  for (const w of words) {
    if (!current || current.surah !== w.surah || current.ayah !== w.hafsAyah) {
      current = { surah: w.surah, ayah: w.hafsAyah, words: [], ends: [], diffs: [] };
      out.push(current);
    }
    const i = current.words.length;
    current.words.push(w.text);
    if (w.hafs !== null) current.diffs.push([i, w.hafs]);
    if (w.end) current.ends.push([i, w.end]);
  }
  return out;
}

/** A line of a printed page: a surah's name, a basmala, or words (positions first–last). */
export type LayoutLine =
  | { kind: "surah_name"; surah: number }
  | { kind: "basmala"; surah: number }
  | { kind: "text"; first: number; last: number };

/** Lines on a page: 15, but 8 on the first two pages (al-Fatiha and the start of al-Baqara). */
export const linesOnPage = (page: number) => (page <= 2 ? 8 : 15);

/**
 * The mushaf's printed pages, line by line. Its file gives the lines of words; before a surah's first
 * line come a line with its name and one with the basmala (al-Fatiha's is its first ayah, al-Tawba
 * has none), as printed. Throws unless every page comes out with its number of lines.
 */
export function layoutOf(m: Mushaf): LayoutLine[][] {
  const { page_starts: pages, line_starts: lines } = m;
  if (!pages || !lines) throw new Error(`${m.mushaf.key}: no pages or lines`);
  const surahAt = new Map(m.surah_starts.map((p, i) => [p, m.surahs[i].number]));
  const out: LayoutLine[][] = [];
  let l = 0;
  pages.forEach((start, i) => {
    const end = i + 1 < pages.length ? pages[i + 1] : m.words.length;
    const page: LayoutLine[] = [];
    if (lines[l] !== start) throw new Error(`${m.mushaf.key}: page ${i + 1} starts at ${start}, not at a line`);
    for (; l < lines.length && lines[l] < end; l++) {
      const surah = surahAt.get(lines[l]);
      if (surah) {
        page.push({ kind: "surah_name", surah });
        if (surah !== 1 && surah !== 9) page.push({ kind: "basmala", surah });
      }
      page.push({ kind: "text", first: lines[l], last: (l + 1 < lines.length ? lines[l + 1] : m.words.length) - 1 });
    }
    if (page.length !== linesOnPage(i + 1)) throw new Error(`${m.mushaf.key}: page ${i + 1} has ${page.length} lines`);
    out.push(page);
  });
  return out;
}

/**
 * Where the divisions start: juz, hizb, and the hizb's parts (quarters in Hafs's and Shu'ba's
 * mushafs, eighths in the North African and Abu 'Amr's). Al-Bazzi's (and so Qunbul's) file has none:
 * there, Hafs's are put on the same words.
 */
export interface Divisions {
  juz: number[];
  hizb: number[];
  part: number[];
  parts: 4 | 8;
}

export function divisionsOf(m: Mushaf, hafs: Mushaf): Divisions {
  // A juz is two hizbs: each starts where its first hizb does. In a few places a file's juz layer is a
  // few ayahs off its own hizb and quarter (or eighth) marks, which the pages show (۞): juz 4 and 11 in
  // Hafs's (its hizb marks are where Tanzil starts those juz), juz 20 and 22 in Qalun's, juz 11 and 26
  // in al-Duri's and al-Susi's. Following the marks keeps a page's juz and its marks together.
  const withJuz = (d: Omit<Divisions, "juz">): Divisions => ({ ...d, juz: d.hizb.filter((_, i) => i % 2 === 0) });
  if (m.juz_starts && m.hizb_starts && (m.thumn_starts || m.rubu_al_hizb_starts)) {
    return withJuz({
      hizb: m.hizb_starts,
      part: m.thumn_starts ?? m.rubu_al_hizb_starts!,
      parts: m.thumn_starts ? 8 : 4,
    });
  }
  const own = divisionsOf(hafs, hafs);
  const hafsNumbers = numbersOf(hafs);
  const at = new Map<number, number>(); // number -> this mushaf's position
  numbersOf(m).forEach(([a, b], p) => {
    for (let n = a; n <= b; n++) at.set(n, p);
  });
  const map = (starts: number[]) =>
    starts.map((h) => {
      const p = at.get(hafsNumbers[h][0]);
      if (p === undefined) throw new Error(`${m.mushaf.key}: no word for Hafs's division at ${h}`);
      return p;
    });
  return withJuz({ hizb: map(own.hizb), part: map(own.part), parts: own.parts });
}
