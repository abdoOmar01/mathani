// The ten readers (القراء العشرة) and their twenty rawis, as «البدور الزاهرة» (pipeline/badur.ts)
// names them, and finding those names in the book's text. Pure functions only (tested in
// pipeline/qiraat.test.ts).
import { join } from "node:path";
import { ROOT } from "./common.ts";
import { matchHeadword } from "./gharib.ts";
import type { SourceInfo } from "./nuzul.ts";
import type { QuranWords } from "./quote.ts";

export const BADUR_FILE = join(ROOT, "pipeline", "sources", "badur.json");
export const BADUR_BOOK = 57;
/** The surahs: from «[سورة الفاتحة]» to the end of «الناس» (page 346 opens «باب التكبير»). */
export const BADUR_PAGES = { from: 11, to: 346 };

/** A reader and his two rawis (طريق الشاطبية for the seven, الدرة for the three). */
export interface Reader {
  key: string;
  name: string;
  rawis: [key: string, name: string][];
}

export const READERS: Reader[] = [
  { key: "nafi", name: "نافع", rawis: [["qalun", "قالون"], ["warsh", "ورش"]] },
  { key: "ibn-kathir", name: "ابن كثير", rawis: [["bazzi", "البزي"], ["qunbul", "قنبل"]] },
  { key: "abu-amr", name: "أبو عمرو", rawis: [["duri-abu-amr", "الدوري"], ["susi", "السوسي"]] },
  { key: "ibn-amir", name: "ابن عامر", rawis: [["hisham", "هشام"], ["ibn-dhakwan", "ابن ذكوان"]] },
  { key: "asim", name: "عاصم", rawis: [["shuba", "شعبة"], ["hafs", "حفص"]] },
  { key: "hamza", name: "حمزة", rawis: [["khalaf-hamza", "خلف"], ["khallad", "خلاد"]] },
  { key: "kisai", name: "الكسائي", rawis: [["abul-harith", "أبو الحارث"], ["duri-kisai", "الدوري"]] },
  { key: "abu-jafar", name: "أبو جعفر", rawis: [["ibn-wardan", "ابن وردان"], ["ibn-jammaz", "ابن جماز"]] },
  { key: "yaqub", name: "يعقوب", rawis: [["ruways", "رويس"], ["rawh", "روح"]] },
  { key: "khalaf", name: "خلف العاشر", rawis: [["ishaq", "إسحاق"], ["idris", "إدريس"]] },
];

export const READER_KEYS = READERS.map((r) => r.key);
/** The reader of each rawi. */
export const READER_OF: Record<string, string> = Object.fromEntries(
  READERS.flatMap((r) => [[r.key, r.key], ...r.rawis.map(([k]) => [k, r.key])]),
);

// The book writes ى for a final ي now and then («أبى عمرو», «دوري على»), and ء/أ loosely.
const Y = "[يى]";
const A = "[أا]";
/**
 * Every way the book names a reader, a rawi or a group of readers, longest first so that «الدوري عن
 * الكسائي» wins over «الدوري» and «خلف عن حمزة» over «خلف». Groups are the terms of al-Shatibiyya and
 * al-Durra: الأخوان (Hamza and al-Kisa'i), الأصحاب (and Khalaf al-'Ashir), الكوفيون, البصريان,
 * المدنيان, الحرميان. A bare «الدوري» is Abu 'Amr's (the book says «دوري علي» or «الدوري عن الكسائي»
 * for the other); a bare «خلف» is the tenth reader, and «خلف عن حمزة» the rawi.
 */
const NAMES: [pattern: string, keys: string[]][] = [
  [`الدوري عن ${A}ب${Y} عمرو?`, ["duri-abu-amr"]], // «عمر وبخلاف»: a typo in 2:4
  [`الدوري عن الكسائ${Y}`, ["duri-kisai"]],
  [`دوري ${A}ب${Y} عمرو`, ["duri-abu-amr"]],
  [`دوري البصري`, ["duri-abu-amr"]],
  [`دوري الكسائ${Y}`, ["duri-kisai"]],
  [`دوري عل${Y}`, ["duri-kisai"]],
  [`خلف عن حمزة`, ["khalaf-hamza"]],
  [`خلف في اختياره|خلف عن نفسه`, ["khalaf"]],
  [`خلف العاشر`, ["khalaf"]],
  [`${A}بو الحارث|${A}ب${Y} الحارث`, ["abul-harith"]],
  [`${A}بو عمرو|${A}ب${Y} عمرو|البصري`, ["abu-amr"]],
  [`${A}بو جعفر|${A}ب${Y} جعفر`, ["abu-jafar"]],
  [`ابن وردان`, ["ibn-wardan"]],
  [`ابن جماز`, ["ibn-jammaz"]],
  [`ابن ذكوان`, ["ibn-dhakwan"]],
  [`ابن عامر|الشامي`, ["ibn-amir"]],
  [`ابن كثير|المكي`, ["ibn-kathir"]],
  [`الثلاثة الأصحاب|الأصحاب`, ["hamza", "kisai", "khalaf"]],
  [`الأخوان|الأخوين|الخوان`, ["hamza", "kisai"]], // «والخوان»: a typo in 31:6
  [`الكوفيون|الكوفيين`, ["asim", "hamza", "kisai", "khalaf"]],
  [`البصريان|البصريين`, ["abu-amr", "yaqub"]],
  [`المدنيان|المدنيين`, ["nafi", "abu-jafar"]],
  [`الحرميان|الحرميين`, ["nafi", "ibn-kathir"]],
  [`الدوري`, ["duri-abu-amr"]],
  [`السوسي`, ["susi"]],
  [`قالون`, ["qalun"]],
  [`ورش`, ["warsh"]],
  [`نافع`, ["nafi"]],
  [`البزي`, ["bazzi"]],
  [`قنبل`, ["qunbul"]],
  [`هشام`, ["hisham"]],
  [`شعبة`, ["shuba"]],
  [`حفص`, ["hafs"]],
  [`عاصم`, ["asim"]],
  [`حمزة`, ["hamza"]],
  [`خلاد`, ["khallad"]],
  [`الكسائ${Y}`, ["kisai"]],
  [`علي`, ["kisai"]], // «وعلي»: al-Kisa'i by his name (not «على», which the book writes with ى)
  [`رويس`, ["ruways"]],
  [`روح`, ["rawh"]],
  [`يعقوب`, ["yaqub"]],
  [`إسحاق`, ["ishaq"]],
  [`إدريس`, ["idris"]],
  // Not «بخلف» (بخلف عنه: "with a disagreement among his rawis") nor «خلاف».
  [`خلف`, ["khalaf"]],
];

const NAME_MATCHERS = NAMES.map(([p, keys]) => [new RegExp(`^(?:${p})$`), keys] as const);
const PREFIXES = ["و", "ف", "ل", "ول", "فل"];
const nameKeys = (s: string) => NAME_MATCHERS.find(([re]) => re.test(s))?.[1];

/** A name found in a text: [start, end, keys of the readers or rawis it names]. */
export type NameSpan = [start: number, end: number, keys: string[]];

/**
 * The readers and rawis a text names, with where. Names are matched on whole words, with the
 * prefixes و ف ل (ولورش، فلقالون، وروح) and ل before ال (للكسائي، للمكي) taken off the first word;
 * «بخلف» (بخلف عنه) is not a name. The span covers the name without its prefix.
 */
export function namesIn(text: string): NameSpan[] {
  const words = [...text.matchAll(/[\u0621-\u064A]+/g)].map((m) => ({ at: m.index, w: m[0] }));
  const out: NameSpan[] = [];
  for (let i = 0; i < words.length; i++) {
    let found: NameSpan | undefined;
    for (let n = Math.min(4, words.length - i); n >= 1 && !found; n--) {
      const rest = words.slice(i + 1, i + n).map((x) => x.w);
      const first = words[i].w;
      const forms: [string, number][] = [[first, 0]];
      for (const p of PREFIXES) {
        const rest = first.slice(p.length);
        if (!first.startsWith(p) || rest.length < 2) continue;
        forms.push([rest, p.length]);
        if (p.endsWith("ل") && rest.startsWith("ل")) forms.push(["ا" + rest, p.length - 1]);
      }
      for (const [f, cut] of forms) {
        const keys = nameKeys([f, ...rest].join(" "));
        if (keys) {
          const last = words[i + n - 1];
          found = [words[i].at + cut, last.at + last.w.length, keys];
          i += n - 1;
          break;
        }
      }
    }
    if (found) out.push(found);
  }
  return out;
}

/** The readers (of the ten) a text names, directly or through one of their rawis, in the book's order. */
export function readersIn(text: string): string[] {
  const named = new Set(namesIn(text).flatMap(([, , keys]) => keys.map((k) => READER_OF[k])));
  return READER_KEYS.filter((k) => named.has(k));
}

/**
 * What an item is about, for how the ayah page shows it:
 *  - `farsh`: a word read differently («قرأ الكوفيون بفتح الياء… والباقون بضم الياء»);
 *  - `usul`: a reader's general rule at this word (madd, ibdal, naql, tashil, imala, idgham, tarqiq,
 *    the sakt and waqf of Hamza, the sila of mim al-jam'), the book's «لا يخفى» and «سبق نظيره»;
 *  - `general`: no reader named: something true for all of them (waqf on «العالمين», «آخر الربع»).
 * The cue is the book's own wording; a mixed item that reads a word differently is `farsh`.
 */
export type Kind = "farsh" | "usul" | "general";

const FARSH =
  /(?:قرأ|قرأه|قرأها|قرءوا|وقرأ)[^.]{0,80}?\s(?:ب|و)?(?:ال)?(?:ضم|فتح|كسر|إسكان|اسكان|سكون|تشديد|تخفيف|حذف|إثبات|اثبات|ياء|تاء|نون|رفع|نصب|جر|خفض|تنوين|ألف|الف|غيب|خطاب|تذكير|تأنيث|توحيد|إفراد|افراد|جمع|همز|بناء|واو|قصر الألف|مد الألف)|والباقون ب|الباقون ب|وضمها الباقون|وفتحها الباقون|وكسرها الباقون|وأسكنها|أسكن|فتح الياء|بياء الغيب|بتاء الخطاب/;
const USUL =
  /مد |المد|قصر|نقل|أبدل|إبدال|ابدال|بدل|سهل|تسهيل|رقق|ترقيق|فخم|تفخيم|أمال|إمالة|امالة|قلل|تقليل|أدغم|إدغام|ادغام|أظهر|إظهار|سكت|السكت|صلة|وصل الهاء|بصلة|الوقف|وقف عليه|إخفاء|غنة|لا يخفى|جلي|سبق|تقدم|نظيره|كنظيره|هاء السكت|الروم|الإشمام/;

/** A ruling that opens with what is done to the word: «حذف حمزة ويعقوب الهاء», «شدد الشين المكي». */
const FARSH_VERB = /^(?:معا\s+)?(?:حذف|أثبت|اثبت|فتح|ضم|كسر|أسكن|اسكن|شدد|خفف|نون|رفع|نصب|جر|خفض|زاد)\s/;

/** The book stating a rule of usul at its first instance: «وكذا كل همزة ساكنة…», «وهذا مذهبه في كل…». */
const RULE = /(?:وكذا|وكذلك)\s+(?:كل|جميع)\s|مذهبه في كل|كل همزة/;

export function classify(text: string): Kind {
  if (!readersIn(text).length) return "general";
  if (USUL.test(text) && RULE.test(text)) return "usul";
  if (FARSH.test(text) || FARSH_VERB.test(text)) return "farsh";
  return USUL.test(text) ? "usul" : "farsh";
}

// ---------- the book: «البدور الزاهرة» ----------

/**
 * A block of the book, in its order:
 *  - `surah`: a surah's heading («[سورة البقرة]», or quoted: «" سورة يس "»);
 *  - `item`: a word or phrase in quotes and what the book says of it («" يكذبون " قرأ الكوفيون…»),
 *    with the lines after it that continue it; `headwords` are the quoted words it opens with
 *    («" غشاوة لهم " و " من يقول "» is two);
 *  - `quarter`: the lists the book gives at the end of each quarter of a hizb (الممال: the words read
 *    with imala or taqlil; المدغم: the words merged, «الصغير» and «الكبير»), and the remarks that follow
 *    them («وههنا فوائد»: «" الأولى "…»), until the next item.
 */
export type Block =
  | { type: "surah"; surah: number; page: number; printed: number }
  | { type: "item"; headwords: string[]; text: string; page: number; printed: number }
  | { type: "quarter"; title: string; lines: string[]; page: number; printed: number };

/** A page of the book as pipeline/shamela.ts reads it (the same shape as pipeline/nuzul.ts BookPage). */
export interface Page {
  id: number;
  printed: number;
  lines: string[];
}

/** Quoted words that are labels of the book's remarks and lists, not words of the Quran. */
const LABEL =
  /^(?:و?ه?هنا فوائد|فوائد|فائدة|تنبيه|تنبيهات(?:: ?\S+)?|تنبيهان|تتمة|تتميم|رءوس الآي(?: الممالة)?|ما ليس برأس آية)\s*[:.]?$/;
/**
 * Labels that are also words of the Quran («الأولى» 93:4, «الكبير» 13:9): labels only inside a
 * quarter's lists and remarks («" الصغير " أخذت…», «" الثانية " إذا وقع…»).
 */
const LIST_LABEL =
  /^(?:الأولى|الثانية|الثالثة|الرابعة|الخامسة|السادسة|السابعة|الثامنة|الأول|الثاني|الثالث|الرابع|الخامس|السادس|السابع|الثامن|الصغير|الكبير)\s*[:.]?$/;
const QUOTED_HEAD = /^((?:"[^"]*"\s*(?:،|,|و(?=\s*"))?\s*)+)(.*)$/; // «" فلم " وقف»: a و that starts a word is the word's
const SURAH_HEADING = /^\[?\s*سورة\s+([^\]"]+?)\s*\]?$/;
/** The list headings at the end of a quarter. */
const QUARTER_TITLE = /^(الممال|المدغم)\s*[:.]?\s*(.*)$/;
/** The end of the book's surahs: «باب التكبير». */
const BOOK_END = /^\[?باب التكبير/;

/** The quoted words a line opens with, and the rest of the line; null if it does not open with a quote. */
export function leadingQuotes(line: string): { quotes: string[]; rest: string } | null {
  const m = QUOTED_HEAD.exec(line);
  if (!m) return null;
  const quotes = [...m[1].matchAll(/"([^"]*)"/g)].map((q) => q[1].trim()).filter(Boolean);
  return quotes.length ? { quotes, rest: m[2].trim() } : null;
}

/** A surah's name as the book heads it, without «عليه السلام» and the و of «والطور», «والفجر». */
export const surahName = (s: string) =>
  s
    .replace(/عليه(?:ا)? السلام/, "")
    .replace(/^و(?=ال)/, "")
    .replace(/^ألم نشرح$/, "الشرح")
    .replace(/^الزلزال$/, "الزلزلة")
    .replace(/^سيدنا ومولانا محمد.*$/, "محمد")
    .trim();

/** Lines are split before a surah heading the book puts at the end of a line («… بهاء السكت. " سورة الأنعام "»). */
function splitHeading(raw: string): string[] {
  const line = raw.replace(/\s+/g, " ").trim();
  const m = /^(.*\S)\s+("\s*سورة\s+[^"]{1,25}")\s*$/.exec(line);
  // «" سورة سيدنا ومولانا محمد - صلى الله عليه وسلم - "»
  if (/^"\s*سورة سيدنا ومولانا محمد/.test(line)) return ['" سورة محمد "'];
  return m ? [m[1], m[2]] : [line];
}

/** Splits the book's pages (its surahs, pages 11–345 on Shamela) into blocks. */
// A surah's list of words with a remark, unquoted, right after its heading: «رددناه، أجر غير، جلي.»
// (التين), «وزرك، ذكرك، رقق الراء فيهما ورش.» (الشرح). Its first word, of at most three, heads it.
const LIST_HEAD = /^\s*([^،.؛"]+?)\s*[،.؛"]/;

export function parseBadur(pages: Page[], surahOf: (name: string) => number): Block[] {
  const out: Block[] = [];
  let current: Block | null = null;
  let bareLabel = false;
  const flush = () => {
    if (current) out.push(current);
    current = null;
  };
  const append = (line: string) => {
    if (!current) return;
    if (current.type === "item") current.text += "\n" + line;
    else if (current.type === "quarter") current.lines.push(line);
  };
  for (const { id: page, printed, lines } of pages) {
    for (const line of lines.flatMap(splitHeading)) {
      if (!line) continue;
      if (BOOK_END.test(line)) {
        flush();
        return out;
      }
      const heading = SURAH_HEADING.exec(line.replace(/"/g, "").trim());
      const surah = heading && (line.startsWith("[") || line.startsWith('"')) ? surahOf(surahName(heading[1])) : 0;
      if (surah) {
        flush();
        out.push({ type: "surah", surah, page, printed });
        continue;
      }
      const title = QUARTER_TITLE.exec(line);
      if (title && (!title[2] || current?.type !== "quarter" || title[1] !== current.title)) {
        flush();
        current = { type: "quarter", title: title[1], lines: title[2] ? [title[2]] : [], page, printed };
        continue;
      }
      const q = leadingQuotes(line);
      const label = q && (LABEL.test(q.quotes[0]) || (current?.type === "quarter" && LIST_LABEL.test(q.quotes[0])));
      // The line after a bare label («" الكبير "» alone) is the list it heads: «" الممات ثم " أعلم بمن…».
      if (q && !label && current?.type === "quarter" && bareLabel) {
        bareLabel = false;
        append(line);
        continue;
      }
      bareLabel = !!(q && label && !q.rest && current?.type === "quarter");
      if (q && !label) {
        flush();
        current = { type: "item", headwords: q.quotes, text: q.rest, page, printed };
        continue;
      }
      if (q && current?.type === "item" && /^(?:تنبيه|فائدة|تتمة)/.test(q.quotes[0])) {
        append(line);
        continue;
      }
      if (q && current?.type !== "quarter") {
        // A remark («" وههنا فوائد "», «" الأولى "…») after an item: it belongs to the quarter's notes.
        flush();
        current = { type: "quarter", title: "فوائد", lines: [line], page, printed };
        continue;
      }
      const head: RegExpExecArray | null = !current && out.at(-1)?.type === "surah" ? LIST_HEAD.exec(line) : null;
      if (head && head[1].trim().split(/\s+/).length <= 3) {
        current = { type: "item", headwords: [head[1].trim()], text: line.trim(), page, printed };
        continue;
      }
      append(line);
    }
  }
  flush();
  return out;
}

// ---------- the committed file ----------

/** Another place of the same item («" قيل " في الموضعين», «" معا "»): [ayah, first word, last word]. */
export type Place = [ayah: number, from: number, to: number];

/**
 * One item of the book on its ayah: the words it is about (word numbers as in data/quran.db, -1 if
 * the headword was not found in the text), the book's headword and text, its kind, the page it is on
 * (Shamela's page id and the printed page) and its other places in the same surah.
 */
export type BadurItem = [
  surah: number, ayah: number, from: number, to: number, headword: string, text: string, kind: Kind, page: number, printed: number, also: Place[],
];
/** A quarter's lists (الممال, المدغم) or remarks (فوائد), on the ayahs of that quarter: from surah:ayah to surah:ayah. */
export type BadurQuarter = [
  fromSurah: number, fromAyah: number, toSurah: number, toAyah: number, title: string, lines: string[], page: number, printed: number,
];

export interface BadurFile {
  source: SourceInfo;
  items: BadurItem[];
  quarters: BadurQuarter[];
}

// ---------- corrections ----------

/**
 * A correction of the book's text: on the page printed `page`, `find` (exact) becomes `replace`.
 * The note says where it comes from (al-Sulami's list, printed at the end of the Shamela edition).
 */
export interface Correction {
  page: number;
  find: string;
  replace: string;
  /** The correction's number in al-Sulami's list ("" for a slip of Shamela's spelling: SPELLING_BY_HAND). */
  note: string;
}

/** Marks a corrected passage, for the ayah page (see CORRECTIONS_BY_HAND). */
export const CORRECTED = "[صُحِّح]";

/**
 * al-Sulami's corrections of «البدور الزاهرة» (Shamela pages 355–357, «تصويبات للشيخ أبي خالد
 * السلمي»), by their number in his list. Shamela's text already has #1, #3, #5, #14 and #15 right.
 * Each corrected passage is followed by «[صُحِّح]» so the ayah page can say so.
 */
export const CORRECTIONS_BY_HAND: Correction[] = [
  { page: 34, find: "وضمها الباقون ووقف عليه يعقوب", replace: `وكسرها الباقون ${CORRECTED} ووقف عليه يعقوب`, note: "٢" },
  { page: 62, find: "الكافرين للبصري والدوري ورويس", replace: `الكافرين معا ${CORRECTED} للبصري والدوري ورويس`, note: "٤" },
  { page: 78, find: "قرأ الكوفيون بنصب الراء،", replace: `قرأ الكوفيون بنصب التاء ${CORRECTED}،`, note: "مستدرك" },
  { page: 85, find: '" سوء " فيه لحمزة', replace: `" سوءا " ${CORRECTED} فيه لحمزة`, note: "٦" },
  {
    page: 88,
    find: '" الصغير " بل رفعه لجميع القراء.',
    replace: `" الصغير " فقد سألوا لأبي عمرو وهشام وحمزة والكسائي وخلف ${CORRECTED}. بل رفعه لجميع القراء.`,
    note: "٧",
  },
  { page: 91, find: "إذ جاءكم للبصري وهشام.", replace: `إذ جعل للبصري وهشام ${CORRECTED}.`, note: "٨" },
  {
    page: 93,
    find: "وما لخلف عن حمزة من السكت وتركه.",
    replace: `وليس لخلف عن حمزة فيه سكت لأنه يقرأ بنصب الميم ${CORRECTED}.`,
    note: "٩",
  },
  { page: 98, find: '" فيكون طيرا "', replace: `" فتكون طيرا " ${CORRECTED}`, note: "١٠" },
  {
    page: 111,
    find: "الدنيا وقربى بالإمالة للأصحاب والتقليل للبصري وورش بخلفه.",
    replace: `الدنيا بالإمالة للأصحاب والتقليل للبصري وورش بخلفه. القرى بالإمالة للبصري والأصحاب والتقليل لورش بلا خلف ${CORRECTED}.`,
    note: "١١",
  },
  {
    page: 112,
    find: "وإذا سهل وسط أو مد فقط.",
    replace: `وإذا سهل جاز له ثلاثة البدل، والقصر متعين على طريق ابن غلبون ${CORRECTED}.`,
    note: "١٢",
  },
  { page: 137, find: "قرأ يعقوب بضم الميم، والباقون بفتحها.", replace: `قرأ يعقوب بضم الميم، والباقون بكسرها ${CORRECTED}.`, note: "١٣" },
];

/**
 * Slips of spelling and punctuation in Shamela's text that hide a name or a word from the parser, put
 * right without a mark (they change no ruling): «قالوون», «على» for «علي» (al-Kisa'i, which the parser
 * takes only with ي), «للبصري» for «البصري», «نوضمهما», «نحذفها», a «،» inside a sentence, and the
 * headwords «إيى أراك» («إني أراك» 6:74) and «ءأسجدو» («ءأسجد» 17:61).
 */
export const SPELLING_BY_HAND: Correction[] = [
  { page: 27, find: "قرأ قالوون وأبو جعفر والبصري وعلى بسكون الهاء", replace: "قرأ قالون وأبو جعفر والبصري وعلي بسكون الهاء", note: "" },
  { page: 105, find: '" إيى أراك "', replace: '" إني أراك "', note: "" },
  { page: 161, find: "والباقون نحذفها على الإفراد", replace: "والباقون بحذفها على الإفراد", note: "" },
  { page: 187, find: "البصريان نوضمهما كذلك", replace: "البصريان وضمهما كذلك", note: "" },
  { page: 187, find: '" ءأسجدو "', replace: '" ءأسجد "', note: "" },
  { page: 217, find: "وغلظ، ورش اللام", replace: "وغلظ ورش اللام", note: "" },
  { page: 278, find: "قرأ للبصري وروح", replace: "قرأ البصري وروح", note: "" },
  { page: 342, find: 'مع ضم الحاء، في " تحضون " وأبو عمرو', replace: 'مع ضم الحاء في " تحضون "، وأبو عمرو', note: "" },
];

/** Marks a word the book's text dropped, put back from the book's own rulings on the same word (see ADDED_BY_HAND). */
export const ADDED = "[زِيد]";

/**
 * Words the book's text dropped, put back where its own rulings on the same word, everywhere else,
 * give them. Each is followed by «[زِيد]» so the ayah page can say so.
 */
export const ADDED_BY_HAND: Correction[] = [
  // «عاصم» in «يحسب»: «فتح السين ابن عامر وعاصم وحمزة وأبو جعفر» at 2:273, 3:78, 18:18, 33:20, 75:3…
  { page: 290, find: "فتح السين ابن عامر وأبو جعفر وحمزة", replace: `فتح السين ابن عامر وعاصم ${ADDED} وأبو جعفر وحمزة`, note: "" },
];

/** The pages with each correction made. Throws if a correction's text is not on its page. */
export function applyCorrections(pages: Page[], corrections: Correction[]): Page[] {
  const out = pages.map((p) => ({ ...p, lines: [...p.lines] }));
  for (const c of corrections) {
    const page = out.find((p) => p.printed === c.page);
    const i = page?.lines.findIndex((l) => l.includes(c.find)) ?? -1;
    if (!page || i < 0) throw new Error(`correction not found on page ${c.page}: ${c.find}`);
    page.lines[i] = page.lines[i].replace(c.find, c.replace);
  }
  return out;
}

// ---------- placing the items on the text ----------

/** Items whose place the search gets wrong, by "surah:printed page:headword" -> [ayah, first word, last word]. */
export const PLACES_BY_HAND: Record<string, Place> = {
  // The book misspells the word: «ولتكلموا» for «وَلِتُكْمِلُوا۟», «بصطة» for «بَسْطَةً», «ولا يهتم» for
  // «وَلَـٰيَتِهِم», «سيىء» for «سِىٓءَ», «تنيت» for «تُنۢبِتُ».
  "2:46:ولتكلموا العدة": [185, 35, 36],
  "2:52:بصطة": [247, 31, 31],
  "8:133:ولا يهتم": [72, 24, 24],
  "11:157:سيىء": [77, 4, 4],
  // Spelled as read («رثاء», «رآى», «ونآى», «فأووا», «اللائي», «لنسألهم»), not as written.
  "2:55:رثاء": [264, 11, 11],
  "12:161:رآى": [24, 7, 7],
  "17:188:ونآى": [83, 5, 5],
  "41:285:ونآى": [51, 5, 5],
  "18:190:فأووا": [16, 6, 6],
  "33:253:اللائي": [4, 11, 11],
  "65:322:واللائي معا": [4, 0, 0],
  "15:177:لنسألهم": [92, 1, 1],
  // Further ahead than the search looks for a two-word phrase.
  "15:177:إني أنا": [89, 1, 2],
  "17:189:قادر": [99, 8, 8],
  "29:246:آية من ربه": [50, 4, 6],
  "30:247:لقاء ربهم": [8, 19, 20],
  "83:339:وتعرف في وجوههم نضرة": [24, 0, 3],
  "6:105:برئ": [78, 14, 14],
  "26:233:برئ": [216, 4, 4],
  // Found ayahs before the word: «تعملون» is 27:93's (with the readers of «بغافل عما تعملون»), not
  // 27:90's; «لما» 36:32's («لَّمَّا جَمِيعٌ»), not «أَلَمْ» 36:31; «أئنا» 37:36's, not «إِنَّا» 37:31;
  // «أمن» 39:9's, not «مِنْ» 39:8; «اللذين» 41:29's («ٱلَّذَيْنِ أَضَلَّانَا»), not «ٱلَّذِينَ» 41:35.
  "27:239:تعملون": [93, 10, 10],
  "36:266:لما": [32, 2, 2],
  "37:269:أئنا": [36, 1, 1],
  "39:275:أمن": [9, 0, 0],
  "41:283:اللذين": [29, 5, 5],
};

/** Items on more words than their headword: the other places, by the same key. */
export const ALSO_BY_HAND: Record<string, Place[]> = {
  // «تكرمون»: «ولا تحاضون، وتأكلون، وتحبون، قرأ… في الأفعال الأربعة»: 89:17–20.
  "89:342:تكرمون": [[18, 1, 1], [19, 0, 0], [20, 0, 0]],
};

/**
 * Quoted text that is not a word of the Quran but part of the item before it: a line of al-Shatibiyya
 * («" وإن حرف مد قبل همز مغير "»), a word of the book's own remark. By "surah:printed page:headword".
 */
export const CONTINUATIONS = new Set(["2:29:وإن حرف مد قبل همز مغير", "2:41:مناسككم", "2:41:قلوبهم العجل"]);

export interface Placed {
  surah: number;
  ayah: number;
  from: number;
  to: number;
  headword: string;
  text: string;
  page: number;
  printed: number;
  also: Place[];
}

/** The book's quoted words, one by one: «" الصراط، وصراط "» is two, «" يفعلوا. يكفروه "» two. */
export const splitHeadwords = (quotes: string[]) =>
  quotes
    // «" يا بني آدم قد أنزلنا عليكم لباسا - إلى خير "»: the passage up to «خير»; its first words place it.
    .map((q) => q.replace(/\s*-\s*إلى\s.*$/, ""))
    .flatMap((q) => q.split(/[.،,؛;:]|\s-\s/))
    .map((h) => h.replace(/[^\u0621-\u0652\u0670\u0671 ]/g, " ").replace(TRAILING_COUNT, "").replace(/\s+/g, " ").trim())
    .filter(Boolean);

/** «معا», «الثلاثة», «في الموضعين» after a word, inside the quotes («" كثيرا معا "»). */
const TRAILING_COUNT = /\s+(?:معا|معًا|جميعا|في الموضعين|الموضعين|الثلاثة|الأربعة|الخمسة|كله|كلها)\s*$/;
const hasCount = (quotes: string[]) => quotes.some((q) => TRAILING_COUNT.test(q.replace(/[^\u0621-\u0652\u0670\u0671 ]/g, " ").trimEnd()));

/** The imala and taqlil of the quarter lists («بالإمالة للأصحاب والتقليل لورش»). */
const IMALA = /إمال|امال|أمال|تقليل|قلل|بالفتح والتقليل|بين بين/;

/** An item that is on two or more places near each other («معا», «في الموضعين», «الثلاثة»). */
const SEVERAL = /^(?:معا|معًا|جميعا|في الموضعين|الموضعين|في المواضع|الثلاثة|الأربعة)/;

/**
 * The rasm of a word: its letters without dots, alefs or hamzas, so that a headword written in
 * another reading («ونكفر» for Hafs's «وَيُكَفِّرُ», «تجمعون» / «يَجْمَعُونَ», «فيما» / «فَبِمَا»)
 * still matches the text. Vowels and Quranic marks go first.
 */
export function rasm(word: string): string {
  return word
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    // A hamza on a seat is written with the seat in every reading (برئ / «بَرِىٓءٌ»).
    .replace(/ئ/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/[ٱأإآءا]/g, "")
    .replace(/[بتثنيى]/g, "ٮ")
    .replace(/[جحخ]/g, "ح")
    .replace(/ذ/g, "د")
    .replace(/ز/g, "ر")
    .replace(/ش/g, "س")
    .replace(/ض/g, "ص")
    .replace(/ظ/g, "ط")
    .replace(/غ/g, "ع")
    .replace(/ق/g, "ف")
    .replace(/ة/g, "ه")
    .replace(/[^\u0621-\u064A\u066E]/g, "");
}

/** The words of `words` whose rasm is the headword's ([first, last]), from `from` on; runs of up to the headword's word count + 1. */
function matchRasm(headword: string, words: string[], from = 0): [number, number] | null {
  const tokens = headword.split(/\s+/).filter(Boolean);
  const h = tokens.map(rasm).join("");
  if (h.length < 3) return null;
  const w = words.map(rasm);
  for (let i = from; i < w.length; i++) {
    let acc = "";
    for (let j = i; j < w.length && j <= i + tokens.length; j++) {
      acc += w[j];
      if (acc === h) return [i, j];
      if (acc.length >= h.length) break;
    }
  }
  return null;
}

/** How far ahead (in ayahs) a headword is looked for before the far search: see findHeadword. */
const NEAR = 8;

/**
 * Where a headword is, from (ayah, word) of `surah` on. The book follows the text's order, but takes
 * up a word a little late now and then, and some words are common, so the search goes: the next
 * `NEAR` ayahs at the strict spelling levels; the two ayahs before (and the words before `word`);
 * the next three ayahs at the loosest level; the next `NEAR` by rasm (a word quoted in another
 * reading); last, the rest of the surah, strictly (`far`: the
 * caller checks it against the next item).
 */
export function findHeadword(headword: string, quran: QuranWords, surah: number, ayah: number, word: number): (Place & { far?: boolean }) | null {
  const count = quran.counts[surah - 1];
  const tryAyah = (a: number, from: number, strict: boolean, upTo = Infinity): Place | null => {
    const words = quran.of(surah, a);
    if (!words) return null;
    const m = matchHeadword(headword, words.slice(from, upTo), 0, strict);
    // matchHeadword wraps around inside the slice; only a match inside it counts.
    return m ? [a, m[0] + from, m[1] + from] : null;
  };
  for (let a = ayah; a <= Math.min(count, ayah + NEAR); a++) {
    const p = tryAyah(a, a === ayah ? word : 0, true);
    if (p) return p;
  }
  const back = tryAyah(ayah, 0, true, word) ?? tryAyah(ayah - 1, 0, true) ?? tryAyah(ayah - 2, 0, true);
  if (back) return back;
  for (let a = ayah; a <= Math.min(count, ayah + 3); a++) {
    const p = tryAyah(a, a === ayah ? word : 0, false);
    if (p) return p;
  }
  for (let a = ayah; a <= Math.min(count, ayah + NEAR); a++) {
    const words = quran.of(surah, a);
    const m = words && matchRasm(headword, words, a === ayah ? word : 0);
    if (m) return [a, m[0], m[1]];
  }
  for (let a = ayah + NEAR + 1; a <= count; a++) {
    const p = tryAyah(a, 0, true);
    if (p) return Object.assign(p, { far: true });
  }
  return null;
}

/** A phrase's words placed one by one, each within three ayahs of the one before; [] if the first is not found. */
function wordByWord(phrase: string, quran: QuranWords, surah: number, ayah: number, word: number): Place[] {
  const out: Place[] = [];
  let [a, w] = [ayah, word];
  for (const t of phrase.split(" ").filter((x) => x.length > 1)) {
    const p = findHeadword(t, quran, surah, a, w);
    if (!p || (out.length ? p[0] - a > 3 || p[0] < a : p.far)) {
      if (!out.length) return [];
      continue;
    }
    const last = out.at(-1);
    if (last && last[0] === p[0] && p[1] === last[2] + 1) last[2] = p[2];
    else out.push(p);
    [a, w] = [p[0], p[2] + 1];
  }
  return out;
}

/**
 * Places every item of the book on its ayah and words, in order: each headword is looked for from
 * the place of the item before it. Quoted lines right after a quarter's lists that are not found in
 * the ayahs ahead («" رءوس الآي "», «" وتولى، الأعمى "» in a list of imalas) are the list's own lines
 * and go back to it. Each quarter's notes cover the ayahs of the items before them, back to the
 * previous notes.
 */
export function placeItems(blocks: Block[], quran: QuranWords, byHand: Record<string, Place> = {}, continuations = new Set<string>()) {
  type Quarter = { from: [number, number]; to: [number, number]; title: string; lines: string[]; page: number; printed: number };
  const items: Placed[] = [];
  const quarters: Quarter[] = [];
  const unplaced: string[] = [];
  const used = new Set<string>();
  let merged = 0;
  let surah = 0;
  let ayah = 1;
  let word = 0;
  /** The first ayah of the current quarter. */
  let quarterStart: [number, number] | null = null;
  /** The last quarter notes, while no item has been placed after them. */
  let openQuarter: Quarter | null = null;
  /** Whether the item after block `i` is found near `p`: a far jump to a common word is checked so. */
  const confirmed = (i: number, p: Place) => {
    const next = blocks.slice(i + 1, i + 4).find((x) => x.type === "item");
    if (!next || next.type !== "item") return true;
    const h = splitHeadwords(next.headwords)[0];
    const q = h && findHeadword(h, quran, surah, p[0], p[1]);
    return !!q && !q.far;
  };
  for (const [bi, b] of blocks.entries()) {
    if (b.type === "surah") {
      [surah, ayah, word] = [b.surah, 1, 0];
      continue;
    }
    if (b.type === "quarter") {
      openQuarter = { from: quarterStart ?? [surah, 1], to: [surah, ayah], title: b.title, lines: [...b.lines], page: b.page, printed: b.printed };
      quarters.push(openQuarter);
      continue;
    }
    if (!surah) continue;
    const key = `${surah}:${b.printed}:${b.headwords.join(" ")}`;
    const heads = splitHeadwords(b.headwords);
    if (continuations.has(key) && items.length) {
      used.add(key);
      items.at(-1)!.text += `\n" ${b.headwords.join(" ، ")} " ${b.text}`;
      continue;
    }
    // In a quarter's lists, a quoted word said to be read with imala or taqlil is a line of the list.
    if (openQuarter && !byHand[key] && IMALA.test(b.text.slice(0, 60))) {
      openQuarter.lines.push(`" ${b.headwords.join(" ، ")} " ${b.text}`.trim());
      merged++;
      continue;
    }
    const places: Place[] = [];
    if (byHand[key]) {
      places.push(byHand[key]);
      used.add(key);
    }
    else {
      let [a, w] = [ayah, word];
      for (const h of heads) {
        // A phrase the text has across two ayahs («" فأرهبون وفاتقون "»), or that the search cannot
        // spell whole, is placed word by word.
        let whole = findHeadword(h, quran, surah, a, w);
        // A far match is kept if it is a phrase, or the next item follows it, or it is a word of 4
        // letters or more within 15 ayahs (rarer words; the book skips stretches without khilaf).
        const rare = h.replace(/[^\u0621-\u064A]/g, "").length >= 4 && whole && whole[0] - a <= 15;
        if (whole?.far && h.split(" ").length < 3 && !rare && !confirmed(bi, whole)) whole = null;
        // Right after a quarter's lists, a far match is a line of the list («" الكافرين "»).
        if (whole?.far && openQuarter) whole = null;
        const found = whole ? [whole] : wordByWord(h, quran, surah, a, w);
        for (const p of found) {
          places.push(p);
          [a, w] = [p[0], p[1]];
        }
      }
    }
    if (!places.length && openQuarter) {
      openQuarter.lines.push(`" ${b.headwords.join(" ، ")} " ${b.text}`.trim());
      merged++;
      continue;
    }
    if (!places.length) unplaced.push(`${key} — ${b.text.slice(0, 70)}`);
    if (places.length && (SEVERAL.test(b.text) || hasCount(b.headwords)) && !byHand[key]) {
      const [a0, , t0] = places.at(-1)!;
      const again = findHeadword(heads.at(-1)!, quran, surah, a0, t0 + 1);
      if (again && again[0] - a0 <= 15) places.push(again);
    }
    if (places.length && ALSO_BY_HAND[key]) {
      places.push(...ALSO_BY_HAND[key]);
      used.add(`also ${key}`);
    }
    const [first, ...also] = places.length ? places : [[ayah, -1, -1] as Place];
    items.push({ surah, ayah: first[0], from: first[1], to: first[2], headword: b.headwords.join(" — "), text: b.text, page: b.page, printed: b.printed, also });
    if (places.length) {
      [ayah, word] = [first[0], first[1]];
      if (openQuarter || !quarterStart) quarterStart = openQuarter ? [surah, first[0]] : [surah, 1];
      openQuarter = null;
    }
  }
  // A fix by hand whose item is gone (the parser or the book changed) must be looked at again.
  for (const k of [...Object.keys(byHand), ...continuations, ...(byHand === PLACES_BY_HAND ? Object.keys(ALSO_BY_HAND).map((k) => `also ${k}`) : [])]) if (!used.has(k)) unplaced.push(`${k} — a fix by hand that matched no item`);
  return { items, quarters, unplaced, merged };
}

// ---------- a ruling, reading by reading ----------

/** The twenty rawis, in the readers' order. */
export const RAWIS = READERS.flatMap((r) => r.rawis.map(([k]) => k));
const RAWIS_OF: Record<string, string[]> = Object.fromEntries([
  ...READERS.map((r) => [r.key, r.rawis.map(([k]) => k)]),
  ...RAWIS.map((k) => [k, [k]]),
]);

/** One reading of a ruling: what is read, by which rawis, and a note («بخلف عن الدوري»: one of his two ways). */
export interface Reading {
  reading: string;
  rawis: string[];
  note: string;
}

// «الباقون», «غيرهم»: every rawi the ruling has not named.
// («كغيره من باقي العشرة»: like the others, not who reads what.)
const REST = /(?<![\u0621-\u064A])(?<!من\s)(?:(?:و?ال)?باقون|(?:و?ال)?باقين|باقي القراء|باقي العشرة|و?غيرهما|و?غيرهم|و?غيره)(?![\u0621-\u064A])/g;
const KHULF = /\s*(?:ب|من غير )?(?:خلف|خلاف)\s+عن(?:ه|هما|هم)(?![\u0621-\u064A])/;
// Between two names of one group: «و», «،», «عن» (a rawi «عن» his reader), «بخلف عنه»…
const JOIN = /^[\s،,و]*(?:(?:ب|من غير )?(?:خلف|خلاف)\s+عن(?:ه|هما|هم)[\s،,و]*)?$/;
const OPENER = /^(?:و?(?:قد\s+)?قرأ(?:ه|ها|هما|وا)?|و?قرءوا)(?:\s+|$)/;
// The book's remarks after a reading: «وهو آخر الربع», «وقد تقدم…».
const REMARK = /\s+(?:و?لا [\u0621-\u064A]+ (?:فيه|فيها|لهما|لهم|له)(?![\u0621-\u064A])|و?لا خلاف|و?هو آخر|و?قد تقدم|كما تقدم|ولا يخفى|وهذا مذهب|وتقدم|وسبق).*$/;
// Leading «و» is the book's «and» (one: «ووقف» is «and he stopped»).
// («وقف عليه» is «he stopped on it»: its و is the word's.) A reading's last words that open the next
// sentence («… دون الوقف وقرأ», «… في الحالين واختلف عن») go too.
const trim = (s: string) =>
  s
    .replace(/^[\s،,.؛]+(?:و(?!صلا|قفا|قف(?![\u0621-\u064A]))(?=[\u0621-\u064A]{2}))?|^و(?!صلا|قفا|قف(?![\u0621-\u064A]))(?=[\u0621-\u064A]{2})|[\s،,.؛]+$/g, "")
    .replace(/^[وف](?![\u0621-\u064A])\s*/, "") // «و», «ف» alone, before a name the split took («وورش على أصله»، «فابن كثير»)
    .replace(/\s+(?:و?قرأ|و?اختلف عن|[وف]?ل|[وف]|وهو)$/, "")
    .trim();
// The book's asides inside a ruling, up to the end of their clause: «وهو الوجه الثاني لأبي جعفر»,
// «وذكر الشاطبي الخلاف لهشام…», «ولا يخفى ترقيق رائه لورش». They name rawis but are no reading.
// (Up to a «وقرأ» or «والباقون» too: «وهو الوجه الثاني لهشام وقرأ الشامي…».)
const ASIDE = /(?<=^|[\s،.])و?(?:ذكر|بهذا الوجه|هو الوجه|لا يخفى|لا خلاف|أجمع(?:وا)?|اتفق(?:وا)?|لا إبدال|أما (?:عند|في) الوقف)(?![\u0621-\u064A])(?:(?!\sو?(?:قرأ|الباقون))[^،.])*/g;
// «وأبدل», «وفتحها»: a verb that starts a reading, in a gap after another reading.
const VERB_AT =
  /\sو(?:أبدل|ابدل|فتح|ضم|كسر|أسكن|اسكن|حذف|أثبت|اثبت|شدد|خفف|سهل|أمال|قلل|رقق|فخم|غلظ|نقل|أدغم|أظهر|مد|قصر|زاد|نون|وقف|سكن|وافق)(?:ه|ها|هما|هم|هن)?(?![\u0621-\u064A])(?!\s+(?:مفتوحة|مضمومة|مكسورة|ساكنة|واحدة|مشددة|مخففة)(?![\u0621-\u064A]))/; // («ونون مفتوحة»: a noun)
// A sentence that goes on with the ruling: «والباقون…», «وقرأ…», or one that opens with a name.
// («والوجه الثاني للدوري…» too: it goes on to «والباقون».)
const GOES_ON = /^[\s.،]*و?(?:قرأ|قرءوا|الباقون|الباقين|باقي|غيرهم|الوجه)/;

/**
 * Splits a ruling of «البدور الزاهرة» into its readings: «قرأ عاصم والكسائي… بإثبات ألف… والباقون
 * بحذفها» is two, one by six rawis and one by the other fourteen. The names of one reading come
 * together; what they read follows them («قرأ X بكذا») or comes before them («فتح الياء المدنيان»).
 * «الباقون» and «غيرهم» are every rawi not named before. Returns null when the ruling does not split
 * this way (no names, or a reading with no words): it is then shown as the book writes it only.
 */
export function parseRuling(text: string): Reading[] | null {
  text = text.replace(/\s*\[(?:صُحِّح|زِيد)\]/g, ""); // the marks of a correction (CORRECTED, ADDED)
  // «رقق ورش راء دائرة…، وقرأ المكي والبصري بضم السين، والباقون بفتحها»: a remark on Warsh's usul before
  // the ruling. He reads with the others, then that.
  const lead = text.match(/^\s*(?:رقق|غلظ|فخم)\s+ورش\s[^،.]*?(?=\s*[،.]|\s+وقرأ\s)/);
  if (lead) {
    const rest = parseRuling(text.slice(lead[0].length).replace(/^[\s،.]+/, ""));
    const remark = { reading: lead[0].trim().replace(/\s+ورش(?=\s)/, ""), rawis: ["warsh"], note: "" };
    if (rest) return rest.some((r) => r.rawis.includes("warsh")) ? combineReadings(rest, [remark]) : [remark, ...rest];
  }
  // The ruling's sentences, while they go on with it; what follows is commentary.
  const sentences = text.split(/(?<=[.\n])/);
  let body = sentences[0];
  for (const next of sentences.slice(1)) {
    if (!next.trim()) {
      body += next; // the line break after a «.»
      continue;
    }
    const name = namesIn(next)[0];
    // (Not «فأبو جعفر يوافق غيره…»: a «ف» draws the conclusion of what came before.)
    if (!GOES_ON.test(next) && !(name && name[0] <= next.search(/\S/) + 2 && !/^\s*ف/.test(next))) break;
    body += next;
  }
  // («يعقوب بتمامه»: both his rawis, not what he reads.)
  body = body.replace(/\n/g, " ").replace(ASIDE, "").replace(/\s(?:بتمامه|بكماله)(?![\u0621-\u064A])/g, "");
  type Name = { start: number; end: number };
  type Group = Name & { keys: string[]; rest: boolean; names: Name[]; note: string; aside: boolean };
  // «لحمزة», «وللدوري»: «for Hamza», a remark about him, not who reads what.
  // (namesIn's span starts after «ل», «ول», or, before «ال», at «لل».)
  const forName = (start: number) =>
    /(?:^|[^\u0621-\u064A])[وف]?ل$/.test(body.slice(Math.max(0, start - 3), start)) || body.startsWith("لل", start);
  const spans: Group[] = [
    // («مثل شعبة»: a reading likened to his, not his.)
    ...namesIn(body)
      .filter(([start]) => !/مثل\s+$/.test(body.slice(Math.max(0, start - 5), start)))
      .map(([start, end, keys]) => ({ start, end, keys, rest: false, names: [{ start, end }], note: "", aside: forName(start) })),
    ...[...body.matchAll(REST)].map((m) => ({ start: m.index, end: m.index + m[0].length, keys: [], rest: true, names: [], note: "", aside: false })),
  ].sort((a, b) => a.start - b.start);
  const nameText = (n: Name) => body.slice(n.start, n.end);
  const groups: Group[] = [];
  for (const s of spans) {
    const last = groups.at(-1);
    const between = body.slice(last?.end ?? 0, s.start);
    // «قرأ أبو عمرو بخلف عن الدوري»: one reading, one way of al-Duri's.
    if (last && !last.rest && !s.rest && /^\s*(?:ب|من غير )?(?:خلف|خلاف)\s+عن\s*$/.test(between)) {
      const of = new Set(last.keys.flatMap((k) => RAWIS_OF[k] ?? []));
      if (s.keys.flatMap((k) => RAWIS_OF[k] ?? []).every((r) => of.has(r))) {
        last.end = s.end;
        last.note = `بخلف عن ${nameText(s)}`;
        continue;
      }
    }
    if (last && !last.rest && !s.rest && !s.aside && !last.aside && JOIN.test(between)) {
      const k = between.match(KHULF);
      // «بخلف عنه» after one name of several is his; «عنهما», «عنهم», as the book says.
      if (k) last.note = /عنه$/.test(k[0]) && last.names.length > 1 ? `بخلف عن ${nameText(last.names.at(-1)!)}` : k[0].trim();
      last.end = s.end;
      last.keys.push(...s.keys);
      last.names.push(...s.names);
    } else groups.push({ ...s, keys: [...s.keys], names: [...s.names] });
  }
  // Two «الباقون» in a row, with no names between: not a ruling this splits.
  if (!groups.length || groups.some((g, i) => g.rest && groups[i - 1]?.rest)) return null;

  // The text between groups: what the group before reads (when it starts «ب…»), up to the last «،»
  // or «.»; the rest, what the group after does.
  const prefix: string[] = groups.map(() => "");
  const suffix: string[] = groups.map(() => "");
  const khulfAfter = (g: Group, gap: string) => {
    const k = gap.match(KHULF);
    if (!k || k.index! >= 3) return gap;
    g.note = /عنه$/.test(k[0]) && g.names.length > 1 ? `بخلف عن ${nameText(g.names.at(-1)!)}` : k[0].trim();
    return gap.slice(k.index! + k[0].length);
  };
  groups.forEach((g, i) => {
    const from = i ? groups[i - 1].end : 0;
    let gap = body.slice(from, g.start);
    if (i) {
      gap = khulfAfter(groups[i - 1], gap);
      const cut = Math.max(gap.lastIndexOf("،"), gap.lastIndexOf("."), gap.lastIndexOf("؛"));
      // A verb-first reading («وأبدل همزه ورش…», «ورقق ورش راءه») after one that reads «بكذا», or after
      // one whose verb came before its names («شدد البزي التاء وصلا وخففها غيره», «ويعقوب في الحالين
      // وحذفها غيرهما»): the last verb starts it. (Unless the gap opens with a verb: «… البصريان وكسر
      // الهاء وضم الميم الباقون» is all theirs.)
      const verbs = /^\s*ب/.test(body.slice(g.end)) ? [] : [...gap.matchAll(new RegExp(VERB_AT.source, "g"))];
      const verb = verbs.length ? verbs.at(-1)!.index : -1;
      const verbFirst = gap.search(VERB_AT) !== 0;
      if (groups[i - 1].aside) {
        if (cut >= 0) prefix[i] = gap.slice(cut + 1); // what follows «لفلان كذا» to the next «،» is about him
      } else if (cut >= 0) {
        suffix[i - 1] = gap.slice(0, cut);
        prefix[i] = gap.slice(cut + 1);
      } else if (verbFirst && verb > 0) {
        suffix[i - 1] = gap.slice(0, verb);
        prefix[i] = gap.slice(verb);
      } else if (/^\s*ب/.test(gap)) {
        // («… وبعدها اللام المضمومة وكذلك حمزة»: «وكذلك» is the next group's.)
        const at = gap.search(/\sوكذلك\s*$/);
        suffix[i - 1] = at < 0 ? gap : gap.slice(0, at);
        if (at >= 0) prefix[i] = gap.slice(at);
      }
      // No verb, and the gap goes on from the names before it rather than opening with «و»: what the
      // group before reads, up to the «و» (or «وكذلك») before the next names («أثبت ورش الياء وصلا فقط
      // ويعقوب…», «وابن عامر ويعقوب كذلك ولكن مع نصب الفاء وعاصم…», «… مطلقا وكذلك حمزة»).
      else if (!VERB_AT.test(gap) && !g.aside && !/^\s*و/.test(gap) && /\sو(?:كذلك)?\s*$/.test(gap)) {
        const at = gap.search(/\sو(?:كذلك)?\s*$/);
        suffix[i - 1] = gap.slice(0, at);
        prefix[i] = gap.slice(at);
      }
      else prefix[i] = gap;
    } else prefix[i] = gap.slice(Math.max(gap.lastIndexOf("،"), gap.lastIndexOf(".")) + 1);
  });
  const last = groups.length - 1;
  suffix[last] = khulfAfter(groups[last], body.slice(groups[last].end)).split(/[،.]/)[0];

  // «الباقون» are the rawis not named before it; what follows it is about other words or ways, kept
  // only when it names no rawi already given a reading.
  const restAt = groups.findIndex((g) => g.rest);
  const named = new Set(groups.slice(0, restAt < 0 ? groups.length : restAt).flatMap((g) => g.keys.flatMap((k) => RAWIS_OF[k] ?? [])));
  // «الباقون» in a sentence the split stopped before: its readings would be missing.
  if (restAt < 0 && new RegExp(REST.source).test(text)) return null;
  // «والباقون… إلا هشاما»: an exception the split does not follow.
  if (restAt >= 0 && /(?:^|\s)إلا\s/.test(suffix[restAt])) return null;
  // What follows «الباقون» and names rawis again is another part of the ruling («… والباقون بالضم، ووقف
  // عليه يعقوب بهاء السكت», «… وقرأ الشامي وعاصم وحمزة وأبو جعفر بفتح السين والباقون بكسرها»): it is
  // split on its own, and each rawi reads what the two parts give him.
  const next = restAt >= 0 && groups.slice(restAt + 1).some((g) => !g.aside) ? restAt + 1 : -1;
  const out: Reading[] = [];
  const given = new Set<string>();
  for (const [i, g] of groups.entries()) {
    if (next >= 0 && i >= next) break;
    if (g.aside) continue;
    const own = suffix[i].split('"')[0]; // «… " يؤمنون " سبق نظيره»: the next word's remark
    let reading = `${trim(prefix[i]).replace(OPENER, "")} ${trim(own.replace(REMARK, ""))}`
      .replace(/\s+/g, " ")
      .replace(/^أما(?:\s+[^\s،]+)*?\s+(?:فقد|ف(?:قد\s+)?(?:قرأ(?:ه|ها|هما|وا)?|قرءوا))\s+/, "") // «وأما لفظ الأوليان فقرأه…»
      .trim();
    let note = g.note;
    // «وقف عليه البزي بهاء السكت بخلف عنه»: the khulf after what he reads.
    const k = reading.match(new RegExp(`\\s*${KHULF.source.replace(/^\\s\*/, "")}$`));
    if (k && !note) {
      note = /عنه$/.test(k[0]) && g.names.length > 1 ? `بخلف عن ${nameText(g.names.at(-1)!)}` : k[0].trim();
      reading = reading.slice(0, k.index).trim();
    }
    // «واختلف عن قالون فروى عنه…»: his rawis, or his two ways, disagree.
    if (!note && /اختلف\s+عن\s*$/.test(body.slice(Math.max(0, g.start - 12), g.start))) note = "بخلف عنه";
    // «ويعقوب بلا خلاف»: what the reading before reads, without its khulf.
    if (/^(?:ب|من غير )(?:لا )?(?:خلف|خلاف)$/.test(reading) && out.length) reading = `${out.at(-1)!.reading} ${reading}`;
    const rawis = g.rest ? RAWIS.filter((r) => !named.has(r)) : [...new Set(g.keys.flatMap((k) => RAWIS_OF[k] ?? []))];
    if (!rawis.length) continue;
    if (rawis.some((r) => given.has(r))) {
      if (restAt >= 0 && i > restAt) continue;
      return null; // a rawi in two readings: not split right
    }
    rawis.forEach((r) => given.add(r));
    out.push({ reading, rawis: RAWIS.filter((r) => rawis.includes(r)), note });
  }
  // «وأما قنبل فإذا وصل…»: a reading by cases, which the split does not follow.
  if (!out.length || out.some((r) => !r.reading || r.reading.length > 160 || /^(?:أما|فإن|فإذا|إذا)(?![\u0621-\u064A])/.test(r.reading))) return null;
  if (next < 0) return out;
  const more = parseRuling(body.slice(groups[next].start - prefix[next].length));
  return more ? combineReadings(out, more) : null;
}

/** Two parts of one ruling: each rawi reads what the first gives him, then what the second does (if anything). */
export function combineReadings(first: Reading[], second: Reading[]): Reading[] {
  const out: Reading[] = [];
  for (const a of first) {
    const alone = a.rawis.filter((r) => !second.some((b) => b.rawis.includes(r)));
    if (alone.length) out.push({ ...a, rawis: alone });
    for (const b of second) {
      const both = a.rawis.filter((r) => b.rawis.includes(r));
      if (both.length) out.push({ reading: `${a.reading}، ${b.reading}`, rawis: both, note: [a.note, b.note].filter(Boolean).join("، ") });
    }
  }
  return out;
}
