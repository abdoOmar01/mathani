// أسباب النزول: «الصحيح المسند من أسباب النزول» by مقبل بن هادي الوادعي as Shamela publishes it
// (https://shamela.ws/book/11547), parsed once by pipeline/sahih-musnad.ts into the committed
// pipeline/sources/sahih-musnad.json. Also the helpers both books of this kind share (surah names,
// ayah numbers, footnotes): pipeline/naskh.ts uses them for «نواسخ القرآن».
// Pure functions only (tested in pipeline/nuzul.test.ts).
import { join } from "node:path";
import { ROOT } from "./common.ts";
import { toInt } from "./shamela.ts";

export const SAHIH_MUSNAD_FILE = join(ROOT, "pipeline", "sources", "sahih-musnad.json");
export const SAHIH_MUSNAD_BOOK = 11547;
export const SAHIH_MUSNAD_PAGES = 235;

/** A footnote of the book: the page (as printed) it is on, and its text with its number. */
export type Note = [page: number, text: string];

/**
 * One sabab: the ayahs it is about, the ayah text the book quotes for them, the book's paragraphs
 * (narrations, takhrij, the author's remarks; ayah quotes in {braces}), its footnotes, and the page
 * it starts on (Shamela's page id, for the link, and the printed page, for the citation).
 */
export type AsbabEntry = [
  surah: number, from: number, to: number, quote: string, paragraphs: string[], notes: Note[], page: number, printed: number,
];

export interface SourceInfo {
  title: string;
  author: string;
  edition: string;
  url: string;
  fetchedAt: string;
}

export interface SahihMusnadFile {
  source: SourceInfo;
  entries: AsbabEntry[];
}

/** A page of a book: Shamela's page id, the printed page, its lines and its footnotes (shamela.ts pageParts). */
export interface BookPage {
  id: number;
  printed: number;
  lines: string[];
  notes: string[];
}

// ---------- surah names ----------

const letters = (s: string) =>
  s
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\u0621-\u064A ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
/** A surah name reduced for comparison: its letters, without «سورة» and without ال. */
export const bare = (s: string) => letters(s).replace(/^سوره /, "").replace(/(^| )ال/g, "$1").replace(/ /g, "");

/** Other names the books use for a surah (bare letters, as `bare` gives them). */
const ALIASES: Record<string, number> = {
  [bare("قد أفلح")]: 23,
  [bare("بني إسرائيل")]: 17,
  [bare("الم السجدة")]: 32,
  [bare("تنزيل السجدة")]: 32,
  [bare("حم السجدة")]: 41,
  [bare("حم عسق")]: 42,
  [bare("ن")]: 68,
  [bare("المؤمن")]: 40,
  [bare("الملائكة")]: 35,
  [bare("القتال")]: 47,
  [bare("اقتربت")]: 54,
  [bare("الممتحنة")]: 60,
  [bare("تبارك")]: 67,
  [bare("سأل سائل")]: 70,
  [bare("الدهر")]: 76,
  [bare("الرحيق")]: 83,
  [bare("الانشراح")]: 94,
  [bare("هل أتى")]: 76,
  [bare("عم يتساءلون")]: 78,
  [bare("عم")]: 78,
  [bare("التطفيف")]: 83,
  [bare("اقرأ")]: 96,
  [bare("لم يكن")]: 98,
  [bare("أرأيت")]: 107,
  [bare("تبت")]: 111,
  [bare("المسد")]: 111,
  [bare("اللهب")]: 111,
  [bare("الإخلاص")]: 112,
};

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return d[b.length];
}

/**
 * The surah a heading names («سورة آل عمران», «سورة قد أفلح», even misspelt «سورة آل عمرن»), or 0.
 * `names` are Tanzil's Arabic names (index = surah - 1). A name one letter off is accepted when it
 * is the only one that close.
 */
export function surahByName(name: string, names: string[]): number {
  const b = bare(name.replace(/[()]/g, ""));
  if (!b) return 0;
  if (ALIASES[b]) return ALIASES[b];
  const exact = names.findIndex((n) => bare(n) === b);
  if (exact >= 0) return exact + 1;
  if (b.length < 4) return 0;
  const near = names.map((n, i) => [editDistance(bare(n), b), i + 1]).filter(([d]) => d === 1);
  return near.length === 1 ? near[0][1] : 0;
}

/**
 * The ayah numbers a phrase such as «الآية ٧٩», «الآيتان ٢٨٥، ٢٨٦», «الآيات ٨٦، ٨٧ إلى ٨٩» or
 * «الآية٥٩» gives, as [first, last]; null if it gives none.
 */
export function ayahNumbers(phrase: string): [number, number] | null {
  const nums = [...phrase.matchAll(/[٠-٩\d]+/g)].map((m) => toInt(m[0])).filter((n) => n > 0);
  return nums.length ? [Math.min(...nums), Math.max(...nums)] : null;
}

/** A footnote's number: «١ أبو أحمد…», «(١) أخرجه…». */
const noteNumber = (note: string) => /^\(?([٠-٩\d]+)\)?\s*[-–]?\s/.exec(note)?.[1];

/**
 * Whether `text` carries footnote marker `n`: «(١)», or a digit right after a word («أحمد١»), but
 * not a number in a reference such as «ج١ ص٢٧٤» or «رقم ١٩٢٥».
 */
export function hasNoteMarker(text: string, n: string): boolean {
  const escaped = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`\\(${escaped}\\)`).test(text)) return true;
  return new RegExp(`(?<![جص]|رقم|[٠-٩\\d])(?<=[\\u0621-\\u064A\\u064B-\\u0652"»)\\]}])${escaped}(?![٠-٩\\d])`).test(text);
}

/**
 * Gives each footnote of a page to the entry whose text on that page carries its marker (the first
 * such entry); a note no entry marks goes to the last entry on the page. `onPage` are the entries
 * with text on the page, in order, each with its lines there.
 */
export function assignNotes<T>(notes: string[], printed: number, onPage: { entry: T; lines: string[] }[], add: (entry: T, note: Note) => void) {
  if (!onPage.length) return;
  for (const note of notes) {
    const n = noteNumber(note);
    const owner = (n && onPage.find((e) => e.lines.some((l) => hasNoteMarker(l, n)))) || onPage.at(-1)!;
    add(owner.entry, [printed, note]);
  }
}

// ---------- «الصحيح المسند من أسباب النزول» ----------

const SURAH_HEADER = /^[["«]*سورة ([^\]"»:]{2,30})[\]"»]*\s*:?$/;
/** «قوله تعالى:», «وقوله تعالى:», «قال تعالى:», alone or followed by the quote on the same line. */
const LEAD = /^(?:و?قوله|قال الله|قال) تعالى\s*:?\s*/;
/** The ayah number phrase after a quote: «الآية ٧٩.», «الآيتان ١١ و١٢.», «– الآية ١٢٨.» */
const NUMBER_PHRASE = String.raw`(الآي(?:ة|تان|ات)\s*[٠-٩\d]+(?:\s*(?:[،,و\-–]|إلى)\s*[٠-٩\d]+)*)\s*[.:]?`;
const NUMBER = new RegExp(String.raw`^\s*[-–]?\s*(?:إلى آخر السورة\s*)?${NUMBER_PHRASE}\s*`);
const NUMBER_ANYWHERE = new RegExp(String.raw`\s*[-–]?\s*${NUMBER_PHRASE}`);

/** Where the book ends and its list of references begins. */
const END = /^\[?أهم المراجع/;

export interface SahihMusnadParse {
  entries: AsbabEntry[];
  /** What could not be read and must be looked at: a heading without a quote or number, an unknown surah… */
  problems: string[];
}

/**
 * Splits a quote line «{…} إلى قوله: {…} الآية ١٨٧. قال…» into the quote (every {…} with what joins
 * them), the number phrase (wherever it is after the first quote: «{…} الآيات ٢٩-٣٠ إلى قوله {…}»)
 * and the rest of the line.
 */
function splitQuote(line: string): { quote: string; number: string | null; rest: string } {
  const first = line.indexOf("}");
  const m = first < 0 ? null : NUMBER_ANYWHERE.exec(line.slice(first));
  const number = m ? m[1] : null;
  const text = m ? line.slice(0, first + m.index) + " " + line.slice(first + m.index + m[0].length) : line;
  const close = text.lastIndexOf("}");
  if (close < 0) return { quote: text.trim(), number, rest: "" };
  const rest = text
    .slice(close + 1)
    .replace(/^[\s.:،–-]+/, "")
    .trim();
  return { quote: text.slice(0, close + 1).replace(/\s+/g, " ").trim(), number, rest };
}

/**
 * Reads the book: surah headers («"سورة البقرة":», «[سورة آل عمران]») set the surah; an entry opens
 * with «قوله تعالى:», then the ayah quoted in braces and its number («الآية ٧٩.», possibly on the
 * next line or page), and runs to the next entry or surah. The introduction (before the first surah)
 * and the list of references at the end are skipped.
 * `names`: Tanzil's surah names. Entries whose number is missing get ayah 0 and a problem, for the
 * caller to locate by the quote.
 */
export function parseSahihMusnad(pages: BookPage[], names: string[]): SahihMusnadParse {
  const out: SahihMusnadParse = { entries: [], problems: [] };
  let surah = 0;
  let current: AsbabEntry | null = null;
  /** After a lead line, waiting for the quote; after the quote, waiting for the number. */
  let pending: "quote" | "number" | null = null;
  for (const page of pages) {
    const onPage: { entry: AsbabEntry; lines: string[] }[] = [];
    const linesOf = (e: AsbabEntry) => {
      let slot = onPage.find((x) => x.entry === e);
      if (!slot) onPage.push((slot = { entry: e, lines: [] }));
      return slot.lines;
    };
    const open = (quoteLine: string, first?: string) => {
      const e: AsbabEntry = [surah, 0, 0, "", first ? [first] : [], [], page.id, page.printed];
      out.entries.push(e);
      current = e;
      linesOf(e).push(quoteLine);
      pending = quoteLine && !first ? "quote" : null;
      if (quoteLine && !first) handleQuote(e, quoteLine);
    };
    if (current) linesOf(current);
    for (const line of page.lines) {
      if (END.test(line)) {
        assignNotes(page.notes, page.printed, onPage, (e, n) => e[5].push(n));
        return out;
      }
      const h = SURAH_HEADER.exec(line);
      if (h && line.length < 40) {
        const s = surahByName(h[1], names);
        if (!s) out.problems.push(`page ${page.id}: unknown surah «${line}»`);
        else if (s < surah) out.problems.push(`page ${page.id}: surah goes back from ${surah} to ${s} («${line}»)`);
        else surah = s;
        current = null;
        pending = null;
        continue;
      }
      if (!surah || /^[\s.…]*$/.test(line)) continue; // the introduction, a row of dots
      const lead = LEAD.exec(line);
      if (lead && (lead[0].length === line.length || line[lead[0].length] === "{")) {
        open(line.slice(lead[0].length).trim());
        if (!current![3]) pending = "quote";
        continue;
      }
      if (!current) {
        // A surah whose sabab the book gives without a quote of its own (short surahs: «سورة الفتح»
        // then the narration): an entry for the ayah its text quotes first, located by the caller.
        open("", line);
        continue;
      }
      const e: AsbabEntry = current;
      linesOf(e).push(line);
      if (pending === "quote" && line.startsWith("{")) {
        handleQuote(e, line);
        continue;
      }
      // (handleQuote, a closure, sets `pending`: TypeScript's narrowing cannot see it.)
      if ((pending as typeof pending | "number") === "number") {
        const m = NUMBER.exec(line);
        if (m) {
          setNumber(e, m[1], page);
          const rest = line.slice(m[0].length).trim();
          if (rest) e[4].push(rest);
          continue;
        }
      } else if (pending === "quote") {
        out.problems.push(`page ${page.id}: a lead without a quote, ${e[0]}`);
      }
      pending = null;
      e[4].push(line);
    }
    assignNotes(page.notes, page.printed, onPage, (e, n) => e[5].push(n));
  }
  return out;

  function handleQuote(e: AsbabEntry, line: string) {
    const { quote, number, rest } = splitQuote(line);
    e[3] = e[3] ? `${e[3]} ${quote}` : quote;
    pending = "number";
    if (number) setNumber(e, number);
    if (rest) e[4].push(rest);
  }
  function setNumber(e: AsbabEntry, phrase: string, page?: BookPage) {
    const n = ayahNumbers(phrase);
    if (!n) out.problems.push(`page ${page?.id ?? e[6]}: bad ayah number «${phrase}»`);
    else [e[1], e[2]] = n;
    pending = null;
  }
}
