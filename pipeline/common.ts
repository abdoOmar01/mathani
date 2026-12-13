import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
// QURAN_DATA_DIR lets tests run the pipeline in an isolated directory.
export const DATA_DIR = process.env.QURAN_DATA_DIR ?? join(ROOT, "data");
export const RAW_DIR = join(DATA_DIR, "raw");
export const QF_SYNC_DIR = join(DATA_DIR, "qf-sync");
export const DB_PATH = join(DATA_DIR, "quran.db");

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

