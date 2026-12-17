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

/**
 * Tajweed rules marked in the Quran.com API's tajweed text (pipeline/tajweed.ts), riwayat Hafs
 * 'an 'Asim, in the order the ayah page lists them. `minor`: so common (nearly every ayah) that
 * the ayah page folds them away. Colours are per key in globals.css (.tj-<key>).
 */
export const TAJWEED_RULES = [
  { key: "ikhafa", name: "الإخفاء", minor: false, description: "نون ساكنة أو تنوين قبل أحد حروف الإخفاء الخمسة عشر: تُنطق بين الإظهار والإدغام مع الغنة." },
  { key: "idgham_ghunnah", name: "الإدغام بغنة", minor: false, description: "نون ساكنة أو تنوين قبل أحد حروف «ينمو»: تُدغم فيه مع الغنة." },
  { key: "idgham_wo_ghunnah", name: "الإدغام بلا غنة", minor: false, description: "نون ساكنة أو تنوين قبل اللام أو الراء: تُدغم فيهما إدغامًا كاملًا بلا غنة." },
  { key: "iqlab", name: "الإقلاب", minor: false, description: "نون ساكنة أو تنوين قبل الباء: تُقلب ميمًا مخفاة مع الغنة." },
  { key: "ikhafa_shafawi", name: "الإخفاء الشفوي", minor: false, description: "ميم ساكنة قبل الباء: تُخفى عند الباء مع الغنة." },
  { key: "idgham_shafawi", name: "الإدغام الشفوي", minor: false, description: "ميم ساكنة قبل ميم: تُدغم فيها مع الغنة (إدغام مثلين صغير)." },
  { key: "ghunnah", name: "الغنة", minor: false, description: "النون والميم المشددتان: تُنطقان بغنة كاملة بمقدار حركتين." },
  { key: "qalaqah", name: "القلقلة", minor: false, description: "أحد حروف «قطب جد» ساكنًا: يضطرب الصوت عند النطق به حتى تُسمع له نبرة قوية." },
  // The API's one class madda_obligatory (4–5 counts) is split by pipeline/tajweed.ts: a hamza after
  // the madd letter in the same word is muttasil, at the start of the next word munfasil.
  { key: "madda_muttasil", name: "المد الواجب المتصل", minor: false, description: "حرف مد بعده همزة في الكلمة نفسها: يجب مدّه أربع حركات أو خمسًا." },
  { key: "madda_munfasil", name: "المد الجائز المنفصل", minor: false, description: "حرف مد في آخر الكلمة وهمزة في أول التي تليها: يُمد في رواية حفص من طريق الشاطبية أربع حركات أو خمسًا، فإن وُقف على الكلمة صار مدًّا طبيعيًّا." },
  { key: "madda_necessary", name: "المد اللازم", minor: false, description: "حرف مد بعده سكون أصلي، كبعض الحروف المقطعة في أوائل السور: يُمد ست حركات لزومًا." },
  { key: "madda_permissible", name: "المد العارض للسكون", minor: false, description: "حرف مد أو لين قبل آخر حرف في الكلمة، يُسكَّن للوقف عليها كأواخر الآيات: يجوز مدّه حركتين أو أربعًا أو ستًّا." },
  { key: "idgham_mutajanisayn", name: "إدغام المتجانسين", minor: false, description: "حرفان اتفقا مخرجًا واختلفا صفة، أولهما ساكن (كالدال في التاء): يُدغم الأول في الثاني." },
  { key: "idgham_mutaqaribayn", name: "إدغام المتقاربين", minor: false, description: "حرفان تقاربا مخرجًا وصفة، أولهما ساكن (كاللام في الراء، والقاف في الكاف): يُدغم الأول في الثاني." },
  { key: "madda_normal", name: "المد الطبيعي", minor: true, description: "حرف مد لا يليه همز ولا سكون: يُمد بمقدار حركتين." },
  { key: "laam_shamsiyah", name: "اللام الشمسية", minor: true, description: "لام «ال» قبل حرف شمسي: تُكتب ولا تُنطق، ويُشدَّد الحرف بعدها." },
  { key: "ham_wasl", name: "همزة الوصل", minor: true, description: "همزة تُنطق عند البدء بالكلمة، وتسقط عند وصلها بما قبلها." },
  { key: "slnt", name: "حرف لا يُنطق", minor: true, description: "حرف مكتوب في رسم المصحف لا يُنطق في الوصل." },
] as const;
export type TajweedRuleKey = (typeof TAJWEED_RULES)[number]["key"];
