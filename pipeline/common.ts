import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
// QURAN_DATA_DIR lets tests run the pipeline in an isolated directory.
export const DATA_DIR = process.env.QURAN_DATA_DIR ?? join(ROOT, "data");
export const RAW_DIR = join(DATA_DIR, "raw");
export const QF_SYNC_DIR = join(DATA_DIR, "qf-sync");
export const DB_PATH = join(DATA_DIR, "quran.db");
/** Mushaf line layout aligned to the Tanzil text (pipeline/layout.ts). */
export const LAYOUT_FILE = join(RAW_DIR, "mushaf-layout.json");

/** Quran Foundation terms: synced content must be refreshed at least every 7 days. */
export const MAX_SYNC_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface TafsirDef {
  slug: string;
  /** Quran Foundation resource id (tafsirs:<id> in Content Sync). */
  qfResourceId: number;
  title: string;
  author: string;
  authorDeathHijri: number | null;
  description: string;
}

// Arabic tafsirs for the MVP, ordered short → long (the first one is the default tab).
export const TAFSIRS: TafsirDef[] = [
  {
    slug: "muyassar",
    qfResourceId: 16,
    title: "التفسير الميسر",
    author: "نخبة من العلماء (مجمع الملك فهد)",
    authorDeathHijri: null,
    description: "تفسير مختصر ميسر صادر عن مجمع الملك فهد لطباعة المصحف الشريف",
  },
  {
    slug: "saadi",
    qfResourceId: 91,
    title: "تيسير الكريم الرحمن",
    author: "عبد الرحمن بن ناصر السعدي",
    authorDeathHijri: 1376,
    description: "تفسير السعدي",
  },
  {
    slug: "ibn-kathir",
    qfResourceId: 14,
    title: "تفسير القرآن العظيم",
    author: "إسماعيل بن عمر ابن كثير",
    authorDeathHijri: 774,
    description: "تفسير ابن كثير، من أشهر كتب التفسير بالمأثور",
  },
];

// Waqf (pause) marks of the Madinah mushaf (Hafs), as encoded in Tanzil's Uthmani text.
export const WAQF_TYPES = [
  { code: "ۘ", key: "lazim", symbol: "مـ", name: "الوقف اللازم", rule: "يلزم الوقف هنا؛ لأن الوصل قد يوهم معنى غير مراد." },
  { code: "ۗ", key: "awla_waqf", symbol: "قلى", name: "الوقف أولى", rule: "الوقف جائز مع كونه أولى من الوصل." },
  { code: "ۚ", key: "jaiz", symbol: "ج", name: "الوقف الجائز", rule: "يجوز الوقف والوصل على السواء." },
  { code: "ۖ", key: "awla_wasl", symbol: "صلى", name: "الوصل أولى", rule: "الوقف جائز مع كون الوصل أولى." },
  { code: "ۙ", key: "mamnu", symbol: "لا", name: "الوقف الممنوع", rule: "لا يوقف هنا؛ لأن الوقف يُخلّ بالمعنى. فإن وقف لضرورة ابتدأ بما قبله." },
  { code: "ۛ", key: "muanaqa", symbol: "∴ ∴", name: "وقف التعانق", rule: "علامتان متعانقتان: إذا وُقف على إحداهما فلا يوقف على الأخرى." },
  { code: "ۜ", key: "sakt", symbol: "س", name: "السكت", rule: "سكتة لطيفة بقدر حركتين من غير تنفس، ثم يُكمل القارئ (في رواية حفص)." },
] as const;


/**
 * Tanzil writes each pause / sajda / hizb mark as its own space-separated token after the word it
 * belongs to; every other token is a word. (Same rule as tokenize() in src/lib/quran-text.ts.)
 */
export const isWordToken = (tok: string) => tok.length > 1 || !/[ۖ-ۭ]/.test(tok);

// Tanzil prefixes the basmala to verse 1 of every surah except 1 and 9 (with small per-surah
// differences, e.g. a shadda on the ba in 95 and 97). A printed mushaf shows it as an un-numbered
// heading, so the app keeps its exact text in surahs.basmala and stores the verse text without it.
const stripMarks = (t: string) => t.replace(/[ً-ٰٟۖ-ۭـ]/g, "").replace(/ٱ/g, "ا");
export function splitBasmala(text: string, surah: number, ayah: number): [string | null, string] {
  if (surah === 1 || surah === 9 || ayah !== 1) return [null, text];
  const words = text.split(" ");
  const basmala = words.slice(0, 4).join(" ");
  if (stripMarks(basmala) !== "بسم الله الرحمن الرحيم") throw new Error(`no basmala prefix at ${surah}:1`);
  return [basmala, words.slice(4).join(" ")];
}
