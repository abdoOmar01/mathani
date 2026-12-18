// الناسخ والمنسوخ: «نواسخ القرآن» (ناسخ القرآن ومنسوخه) by ابن الجوزي as Shamela publishes it (the
// آل زهوي edition, https://shamela.ws/book/38121), parsed once by pipeline/nawasikh.ts into the
// committed pipeline/sources/nawasikh.json: every ayah the book says was claimed abrogated, the
// ayahs cited as abrogating it, the book's discussion, and Ibn al-Jawzi's own verdict.
// Pure functions only (tested in pipeline/naskh.test.ts).
import { join } from "node:path";
import { ROOT } from "./common.ts";
import { assignNotes, surahByName, type BookPage, type Note, type SourceInfo } from "./nuzul.ts";
import { toInt } from "./shamela.ts";

export const NAWASIKH_FILE = join(ROOT, "pipeline", "sources", "nawasikh.json");
export const NAWASIKH_BOOK = 38121;
export const NAWASIKH_PAGES = 211;

/**
 * Ibn al-Jawzi's verdict on the claim: `rejects` (the ayah is not abrogated: محكمة), `affirms`
 * (it is), `partial` (part of it is, or one of its rulings), `undecided` (he reports the views and
 * prefers none, or only says one of them "may be" right), `reported` (he relays the claim, «قال
 * المفسرون: … ثم نسخ», and says nothing of his own about it).
 */
export const VERDICTS = ["rejects", "affirms", "partial", "undecided", "reported"] as const;
export type Verdict = (typeof VERDICTS)[number];

/**
 * One ayah claimed abrogated: its ayahs, the ayahs cited as abrogating it ("9:5"), the book's
 * paragraphs and footnotes, the page it starts on (Shamela id and printed), and the verdict.
 */
export type NaskhEntry = [
  surah: number, from: number, to: number, abrogating: string[], paragraphs: string[], notes: Note[], page: number, printed: number, verdict: Verdict,
];

export interface NawasikhFile {
  source: SourceInfo;
  entries: NaskhEntry[];
}

/** A chapter on a surah: «الباب العاشر باب ذكر الآيات اللواتي ادّعي عليهنّ النّسخ في سورة آل عمران». */
const CHAPTER = /باب ذكر (?:الآيات اللواتي |ما )?ادّ?عي عليه(?:ن|نّ)? ال(?:نّ|ن)سخ (?:في|من) سورة\s*\(?([^\][().،]+?)\)?(?:\s*\[[^\]]*\])?(?:\s*\(.*)?(?:\s+وهي .*)?\s*$/;
/**
 * A surah the book takes up inside the chapter before it, with no chapter of its own: «... فأما سورة
 * الكهف: فليس فيها منسوخ إلا أن السدي يزعم…» (it opens the surah's one entry).
 */
const INLINE_CHAPTER = /^(?:\.\.\.\s*)?(?:فأما|وأما) سورة ([^:،.]{1,25}):/;
/** An ayah's heading in a chapter: «[ذكر الآية الرابعة]». */
const AYAH_HEADING = /^\[?ذكر (?:الآية|الآيات|الآيتين) [^\]]*\]?$/;
/** A reference to ayahs: «[البقرة: ٨٣]», «[التوبة: ٢٩ - ٣٠]», «[النساء: ١٥، ١٦]», «[ص: ٧٠]». */
export const REF = /\[([^\]:[]{1,25}):\s*([٠-٩\d]+(?:\s*[-–،,و]\s*[٠-٩\d]+)*)\s*\]/g;
/** The book after its last chapter: the index and the editor's appendix. */
const END = /^(?:فهرس|الفهرس)/;

/** The ayah references in a text, as [surah, first ayah, last ayah] (0 for a surah name not known). */
export function refsIn(text: string, names: string[]): [number, number, number][] {
  return [...text.matchAll(REF)].map((m) => {
    const nums = m[2].split(/[^٠-٩\d]+/).filter(Boolean).map(toInt);
    return [surahByName(m[1], names), Math.min(...nums), Math.max(...nums)];
  });
}

/**
 * Reads the book's chapters on the surahs: a chapter line sets the surah; each ayah in it opens with
 * «[ذكر الآية …]» (a chapter on one ayah opens with its «قوله تعالى:» at once), and its ayah is the
 * first reference in its first lines. The other references the entry gives with a word of naskh
 * («نسختها», «منسوخ بقوله», «نسخ ذلك») are the ayahs cited as abrogating it. Verdicts are read by hand:
 * the table in pipeline/nawasikh.ts.
 */
export function parseNawasikh(
  pages: BookPage[],
  names: string[],
  locate?: Locate,
): { entries: NaskhEntry[]; problems: string[] } {
  const entries: NaskhEntry[] = [];
  const problems: string[] = [];
  let surah = 0;
  let current: NaskhEntry | null = null;
  /** The chapter's line was just read: its first «قوله تعالى:» opens an entry. */
  let chapterOpen = false;
  /**
   * Stands for a chapter's opening words (before its first ayah) when the page's footnotes are
   * given out: a note they mark («[١٣٠] (١) - أخبرنا…» in the chapter on المائدة) is theirs, not
   * the next entry's, and is left out with them.
   */
  const intro = [] as unknown as NaskhEntry;
  const addNote = (e: NaskhEntry, n: Note) => {
    if (e !== intro) e[5].push(n);
  };
  for (const page of pages) {
    const onPage: { entry: NaskhEntry; lines: string[] }[] = [];
    const linesOf = (e: NaskhEntry) => {
      let slot = onPage.find((x) => x.entry === e);
      if (!slot) onPage.push((slot = { entry: e, lines: [] }));
      return slot.lines;
    };
    if (current) linesOf(current);
    for (let line of page.lines) {
      if (surah && END.test(line)) {
        assignNotes(page.notes, page.printed, onPage, addNote);
        return { entries: finish(entries, names, problems, locate), problems };
      }
      const c = CHAPTER.exec(line);
      if (c) {
        const s = surahByName(c[1].replace(/\s*(?:عليه السلام|صلّى الله عليه وسلّم|صلى الله عليه وسلم).*$/, ""), names);
        if (!s) problems.push(`page ${page.id}: unknown surah «${c[1]}»`);
        else if (s <= surah) problems.push(`page ${page.id}: surah goes back from ${surah} to ${s}`);
        else surah = s;
        // A chapter line may end a paragraph of the chapter before it («… الباب السادس …»).
        const before = line.slice(0, line.search(/(?:\.\.\.\s*)?الباب /)).trim();
        if (before && current) current[4].push(before);
        current = null;
        chapterOpen = true;
        continue;
      }
      if (!surah) continue; // the chapters on naskh in general
      const inline = INLINE_CHAPTER.exec(line);
      if (inline) {
        const s = surahByName(inline[1], names);
        if (s > surah) {
          surah = s;
          current = open(page);
          chapterOpen = false;
          line = line.replace(/^\.\.\.\s*/, "");
          current[4].push(line);
          linesOf(current).push(line);
          continue;
        }
        problems.push(`page ${page.id}: «${line.slice(0, 40)}» names no surah after ${surah}`);
      }
      if (AYAH_HEADING.test(line)) {
        current = open(page);
        chapterOpen = false;
        continue;
      }
      line = line.replace(/^:\s*/, ""); // «: قوله تعالى: …» after a heading
      if (chapterOpen && /^قوله تعالى/.test(line)) current = open(page);
      chapterOpen = false;
      if (!current) {
        linesOf(intro).push(line); // a chapter's opening words, before its first ayah
        continue;
      }

      if (/^\**$/.test(line)) continue; // «***»
      current[4].push(line);
      linesOf(current).push(line);
    }
    assignNotes(page.notes, page.printed, onPage, addNote);
  }
  return { entries: finish(entries, names, problems, locate), problems };

  function open(page: BookPage): NaskhEntry {
    const e: NaskhEntry = [surah, 0, 0, [], [], [], page.id, page.printed, "undecided"];
    entries.push(e);
    return e;
  }
}

/** A sentence that says an ayah abrogates (or was said to abrogate) the entry's ayah. */
const NASKH_WORD = /نسخ|ناسخ|منسوخ/;
/**
 * …unless it only supposes it («ولو كان مثل هذا ناسخا لكان قوله…»), or its word of naskh nearest the
 * reference is denied: «باق غير منسوخ، وهو المراد بقوله…», «فلا يصح نسخ، كما بينا في قوله…»,
 * «تخصيصا لها لا نسخا كما بينا في قوله…».
 */
const SUPPOSED = /لو كان|لو قلنا/;
const DENIED = /(?:غير|لا|لم|ليس|ليست)\s+(?:\S+\s+)?(?:ال|[يت])?$/;

/** Whether the text before a reference says that the ayah referred to abrogates (or was said to). */
function saysNaskh(before: string): boolean {
  if (SUPPOSED.test(before)) return false;
  const words = [...before.matchAll(new RegExp(NASKH_WORD.source, "g"))];
  if (!words.length) return false;
  const k = words.at(-1)!.index;
  return !DENIED.test(before.slice(Math.max(0, k - 16), k).replace(/^\S*\s/, " "));
}
/**
 * The head of a list of the ayahs said to abrogate it: «وقد اختلف أرباب هذا القول في ناسخها على قولين:»,
 * «ثم اختلف هؤلاء في ناسخ ذلك على أربعة أقوال:».
 */
const ABROGATORS = /في ناسخ(?:ها|ه|هما|ذلك| ذلك)(?![\u0621-\u064A])/;
/** An item of such a list: «الأول: أنه قوله…», «والثاني: قوله…», «والقول الثالث:». */
const ITEM = /^\s*و?(?:القول )?ال(?:أول|ثاني|ثالث|رابع|خامس|سادس)\s*:/;

/**
 * The entry's text cut into sentences (at «.», «؟» and line ends; a line ending «:» goes on into the
 * next), each saying whether it starts a line.
 */
function sentences(text: string): { lineStart: boolean; text: string }[] {
  const out: { lineStart: boolean; text: string }[] = [];
  let at = 0;
  let lineStart = true;
  const push = (end: number) => {
    const t = text.slice(at, end);
    if (t.trim()) out.push({ lineStart, text: t });
    lineStart = t.endsWith("\n") || (!t.trim() && lineStart);
    at = end;
  };
  for (const m of text.matchAll(/[.؟]|\n/g)) {
    // A line ending «:» runs on, and so does one whose next line opens «بقوله» («ثم نسخ العفو والصفح\nبقوله: …»).
    if (m[0] === "\n" && (/:\s*$/.test(text.slice(at, m.index)) || /^[\s،]*ب(?:قوله|آية)/.test(text.slice(m.index + 1)))) continue;
    push(m.index + 1);
  }
  if (at < text.length) push(text.length);
  return out;
}

/** Finds the ayah of `surah` a quote comes from, the nearest to `around` first (pipeline/quote.ts). */
export type Locate = (quote: string, surah: number, around: number) => number | null;

/**
 * Sets each entry's ayah and the ayahs cited as abrogating it (an entry not located keeps ayah 0). The ayah is the first reference to
 * the surah in the entry's first lines; an entry that gives none («قوله تعالى: الطَّلاقُ مَرَّتانِ قد
 * زعم قوم…») is located by its quote, near the entry before it.
 */
function finish(entries: NaskhEntry[], names: string[], problems: string[], locate?: Locate): NaskhEntry[] {
  let prev: NaskhEntry | null = null;
  for (const e of entries) {
    // Its first two lines, and the next while a line ends «…أن قوله تعالى:».
    let lines = 2;
    while (lines < 5 && /:\s*$/.test(e[4][lines - 1] ?? "")) lines++;
    const head = e[4].slice(0, lines).join(" ");
    const own = refsIn(head, names).find(([s]) => s === e[0]);
    const quote = e[4][0]?.replace(/^(?:و?قوله(?: تعالى)?|قال تعالى)\s*:?\s*/, "") ?? "";
    const found = !own && locate ? locate(quote, e[0], prev?.[0] === e[0] ? prev[1] : 1) : null;
    if (own) [, e[1], e[2]] = own;
    else if (found) {
      e[1] = e[2] = found;
      problems.push(`located by its quote: ${e[0]}:${found} «${quote.slice(0, 60)}»`);
    } else {
      problems.push(`page ${e[6]}: no ayah of surah ${e[0]} in «${head.slice(0, 80)}» [${e[0]}:${e[7]}:${e[4][0]?.slice(0, 30)}]`);
      continue;
    }
    prev = e;
    const cited = new Set<string>();
    let inList = false; // in a list of the ayahs said to abrogate it
    for (const sentence of sentences(e[4].join("\n"))) {
      if (!sentence.text.trim()) continue;
      // A list runs to the first line that is not one of its items.
      if (inList && sentence.lineStart && !ITEM.test(sentence.text)) inList = false;
      for (const m of sentence.text.matchAll(REF)) {
        const [s, from, to] = refsIn(m[0], names)[0];
        if (!s) {
          problems.push(`page ${e[6]}: unknown surah in ${m[0]}`);
          continue;
        }
        if (s === e[0] && from <= e[2] && to >= e[1]) continue; // the ayah itself
        const before = sentence.text.slice(0, m.index);
        if (!(inList ? !SUPPOSED.test(before) : saysNaskh(before))) continue;
        for (let a = from; a <= to; a++) cited.add(`${s}:${a}`);
      }
      if (ABROGATORS.test(sentence.text)) inList = true;
    }
    e[3] = [...cited];
  }
  return entries;
}
