// الوقف والابتداء from «منار الهدى في بيان الوقف والابتدا» by الأشموني (pipeline/manar.ts): reading
// its paragraphs, the places each one rules on, and his grade for each. Pure functions only (tested
// in pipeline/waqf.test.ts).
import { join } from "node:path";
import { ROOT } from "./common.ts";
import { matchHeadword } from "./gharib.ts";
import type { SourceInfo } from "./nuzul.ts";
import type { QuranWords } from "./quote.ts";
import { toInt } from "./shamela.ts";

export const MANAR_FILE = join(ROOT, "pipeline", "sources", "manar.json");
export const MANAR_BOOK = 6496;
/** The surahs: from «[سورة الفاتحة]» to «[الفلق والناس]» (page 875 is the book's end). */
export const MANAR_PAGES = { from: 47, to: 874 };

// ---------- grades ----------

/**
 * His grades, by his own words for them. He ranks them تام، كاف، حسن، then صالح, «ويعبر عنه بالجائز»,
 * each with its higher form (أتم، أكفى، أحسن، أصلح); then قبيح, and the places that are no stop. Of some he says only that it is better not to («وصله أولى»).
 */
export const GRADES = ["أتم", "تام", "أكفى", "كاف", "أحسن", "حسن", "أصلح", "صالح", "جائز", "الوصل أولى", "أقبح", "قبيح", "ليس بوقف"] as const;
export type Grade = (typeof GRADES)[number];

const T = "[\\u064B-\\u0652]*";
/** Every form a grade takes in the text (singular, dual, plural, accusative), the negated ones first. */
const GRADE_FORMS: [pattern: string, grade: Grade][] = [
  [`(?:ليس|لبس|ليسا|ليست|ليسوا)${T} (?:بوقف|وقف[اً]*|وقوف[اً]*|بوقوف)${T}`, "ليس بوقف"],
  [`(?:لا|ولا) (?:يوقف|وقف)${T} (?:عليه|عليها|عليهما)${T}`, "ليس بوقف"],
  [`(?:الأ${T}و${T}ل${T}ى وصله|وصله|تجاوزه)(?: بما بعده)?(?: (?:أولى|أحسن|أجود))?`, "الوصل أولى"],
  [`(?:أتم|أتمّ)${T}`, "أتم"],
  [`(?:تام|تامّ)(?:ان|ة|ات)?[ًّاٌ]*`, "تام"],
  [`أكفى`, "أكفى"],
  [`كاف(?:يان|ية|يات|ي)?[ًٍا]*`, "كاف"],
  [`أحسن${T}`, "أحسن"],
  [`(?:حسن|حسان|حسنان|حسنة)[ًٌا]*`, "حسن"],
  [`أصلح${T}`, "أصلح"],
  [`صالح(?:ان|ة)?[ًٌا]*`, "صالح"],
  [`جائز(?:ان|ة)?[ًٌا]*`, "جائز"],
  [`أقبح${T}`, "أقبح"],
  [`قبيح(?:ان|ة)?[ًٌا]*`, "قبيح"],
];
const GRADE = `(?:${GRADE_FORMS.map(([p]) => p).join("|")})(?![\\u0621-\\u0652])`;
const gradeOf = (s: string): Grade => GRADE_FORMS.find(([p]) => new RegExp(`^(?:${p})$`).test(s))![1];

/** Which occurrence of a word he means («الثاني ليس بوقف»), and words that say nothing of the grade. */
const NTH = "(?:الأول|الأوّل|الأولى|الثاني|الثانية|الثالث|الأخير|هنا|الأولان|معًا|معا|في الموضعين|في المواضع الثلاثة|في المواضع الأربعة|في المواضع|في الثلاثة?)";
/** Words between a place and its grade: «كلها حسان», «هو حسن», «(كاف)», «أيضًا». */
const FILLER = "(?:كلها|وقفان|وقوف|كلاهما|كلهما|جميعها|وكلها|فهو|هو|وهو|أيضًا|أيضا|وقف|الوقف|عليه|عليها|عليهما|غير)";
const OPENING = new RegExp(`^[\\s،:؛(]*(${NTH})?[\\s،:(–-]*(?:${FILLER}[\\s(]+){0,3}(${GRADE})`);
/** After the grade: it holds only on a reading, a parsing or someone's view (not «على القراءتين»). */
const CONDITION = /^[\s)،؛:]*(?:إن|إذا|لمن|عند|على(?! (?:القراءتين|الوجهين|القولين|القراءات|كل|الحالين))|بناء|فيمن|وقيل|وقال|في قول|بتقدير)(?![\u0621-\u0652])/;
/** Another grade of the same place, further on: «وليس بوقف إن…», «وقيل: كاف», «وكاف لمن…», «لا إن…». */
const OTHER = new RegExp(`(?:^|[\\s،؛:.(])(?:(?:و|أو |ف)\\s?\\(?(${GRADE})\\)?(?=\\s*(?:إن|إذا|لمن|عند|على|أيضًا إن|أيضا إن)[\\s])|وقيل:? \\(?(${GRADE})|وهو (${GRADE})(?= عند))`, "g");

export interface Ruling {
  /** His grades for the place, the one he opens with first; empty if he only discusses it. */
  grades: Grade[];
  /** The grade holds on a reading, a parsing or someone's view, or he gives more than one. */
  conditional: boolean;
}

/** The grade a text opens with, just after the place it rules on, and any other he adds to it. */
export function rulingOf(text: string): Ruling & { nth?: string } {
  const m = OPENING.exec(text);
  const nth = m?.[1] ?? new RegExp(`^[\\s،:؛(]*(${NTH})(?![\\u0621-\\u0652])`).exec(text)?.[1];
  // «ليس بوقف منصوص عليه» says no earlier book names it, not that one may not stop there.
  if (!m || /^\s*منصوص/.test(text.slice(m[0].length))) return { grades: [], conditional: false, nth };
  const rest = text.slice(m[0].length);
  const grades = [gradeOf(m[2])];
  for (const o of rest.matchAll(OTHER)) {
    const g = gradeOf(o[1] ?? o[2] ?? o[3]);
    if (!grades.includes(g)) grades.push(g);
  }
  return { grades, conditional: grades.length > 1 || CONDITION.test(rest), nth };
}

// ---------- paragraphs ----------

export interface ManarPage {
  id: number;
  printed: number;
  lines: string[];
}

export interface Paragraph {
  surah: number;
  page: number;
  printed: number;
  text: string;
  opening?: string;
}

export interface TextFix {
  page: number;
  from: string;
  to: string;
}

/** A quote and its ayah number, as the book writes them: «{مِنْ وَاقٍ (٣٤)} [٣٤]». */
const REF = "\\{([^{}]+)\\}\\s*\\[(?:[٠-٩]+، ?)?([٠-٩]+)\\]"; // «{… (١٤) كَلَّا} [١٤، ١٥]»: the stop is in the second
/** What may stand before the first place of a paragraph. */
const LEAD = "[(\\s]*(?:وكذا |وقوله: |واختلف في قوله: |[وف]\\s?)?(?:(?:وقيل: )?(?:و|ف)?(?:الوقف|لا وقف|لا ?يوقف|يوقف|لا يجوز الوقف)[^{}«»]{0,60})?";
const HEAD = new RegExp(`^${LEAD}${REF}`);
/** Two leads that are the ruling themselves: «ولا يوقف على: {…}», «الوقف التام: {…}». */
const LEAD_RULING: [RegExp, Grade][] = [
  [/^[(\s]*و?لا ?يوقف على:? ?\{/, "ليس بوقف"],
  [/^[(\s]*و?الوقف التام:? ?\{/, "تام"],
];

/** Without the editor's footnote marks, and with آ written as one letter. */
const cleanLine = (s: string) =>
  s
    .replace(/آَ/g, "آ")
    .replace(/\{([^{}]*)\}/g, (_, q: string) => `{${q.replace(/\([٠-٩]*\)?/g, "").replace(/\s+/g, " ").trim()}}`)
    .replace(/\s?\([٠-٩]{1,3}\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
const clean = (s: string) => s.split("\n").map(cleanLine).filter(Boolean).join("\n");

/** «آخر السورة تام»: a line of its own at the end of a surah. */
const SURAH_END = new RegExp(`^(?:و|وإلى |وعلى )?آخر(?: السورة|ها)\\s*،?\\s*(?=${GRADE})`);

/** What a surah's opening says of its stops, among its counts: «…حرفًا، ولا وقف من أولها إلى: «لواحد»…». */
const NO_STOP = /(?:قال الأخفش وغيره )?(?:ولا ?وقف من أو|و?لا وقف فيها|ليس فيها وقف)/;

/**
 * The book's paragraphs that rule on a place: each starts with a line whose first words are a quote
 * and its ayah number; the lines after it, on the next page too, go on with it. What opens a surah
 * (where it was revealed, its counts, its virtues) is left out: `skipped`. Only «لا وقف من أولها إلى…»
 * there is kept, with the surah's first stop: `opening`.
 */
export function parseManar(pages: ManarPage[], surahOf: (name: string) => number) {
  const paragraphs: Paragraph[] = [];
  const skipped: [page: number, line: string][] = [];
  const problems: string[] = [];
  let surah = 0;
  let current: Paragraph | null = null;
  let opening: string | undefined;
  for (const page of pages) {
    for (const [i, line] of page.lines.entries()) {
      const heading = /^\[(?:سورة )?([^\]\d٠-٩:]+)\]$|^سورة ([^\d٠-٩:.،]{1,45}?)(?:\s*\([٠-٩]+\))?$/.exec(line);
      const name = heading && (heading[1] ?? heading[2]).replace(/ (?:-|عليه|عز وجل).*/, "").trim();
      const named = name && (surahOf(name) || surahOf(name.replace(/^و/, ""))); // «سورة والصافات»
      // «الفلق والناس», one text on both: no quotes in it, set by hand.
      const pair = name && !named ? name.split(" و").map(surahOf) : [];
      if (pair.length === 2 && pair[0] === surah + 1 && pair[1] === surah + 2) {
        surah = pair[1];
        current = null;
        continue;
      }
      if (named) {
        if (named !== surah + 1) problems.push(`page ${page.id}: surah ${named} after ${surah} («${line}»)`);
        surah = named;
        current = null;
        opening = undefined;
        continue;
      }
      // A page can end in the middle of a sentence whose next words are a quote.
      const broken: boolean = i === 0 && !!current && !/[.؟!:»}\])]$/.test(current.text);
      if (surah && ((HEAD.test(line) && !broken) || SURAH_END.test(line))) {
        current = { surah, page: page.id, printed: page.printed, text: line, ...(opening && { opening }) };
        opening = undefined;
        paragraphs.push(current);
      } else if (current) current.text += (i === 0 ? " " : "\n") + line;
      else {
        const at = surah ? line.search(NO_STOP) : -1;
        if (at >= 0) opening = line.slice(at);
        else if (opening) opening += `\n${line}`;
        else skipped.push([page.id, line]);
      }
    }
  }
  return { paragraphs, skipped, problems };
}

// ---------- the places of a paragraph ----------

export type Occurrence = "first" | "second" | "third" | "both" | undefined;
const occurrence = (nth: string | undefined): Occurrence =>
  nth === undefined ? undefined
  : /^الأول/.test(nth) && nth !== "الأولان" ? "first"
  : /^الثاني/.test(nth) ? "second"
  : /^الثالث/.test(nth) ? "third"
  : /الموضعين|المواضع|الثلاث|مع[ًا]|الأولان/.test(nth) ? "both"
  : undefined;

/** A place a paragraph rules on: a quote with its ayah, or one «ومثله» gives, without a number. */
export interface Stop extends Ruling {
  quote: string;
  ayah: number | null;
  nth: Occurrence;
  /** Ruled on in passing, further on in a paragraph on another place. */
  aside?: boolean;
}

/**
 * The places a paragraph rules on, in its order:
 * - the quotes it opens with («{…} [١٨٤]، و {…} [١٨٤] كلها حسان»: each has the grade);
 * - a numbered quote further on that a grade follows at once;
 * - the words «ومثله «…»» or «وكذا «…»» adds, with the grade given last.
 * Any other quote is only mentioned. A ruling further on is conditional when what is said before it is
 * («وإن نصبتها بفعل مقدر… كانت الوقوف على {…} كافية»).
 */
export function stopsOf(text: string): Stop[] {
  const end = SURAH_END.exec(text);
  if (end) return [{ quote: "", ayah: null, ...rulingOf(text.slice(end[0].length)), nth: undefined }];
  const run = new RegExp(`${REF}((?:\\s*(?:الأول|الثاني|الأخير))?\\s*(?:،?\\s*(?:وكذا|و|وعلى|و على|ولا على:?)|،)\\s*${REF})*`, "g");
  const like = /(?:و?مثله|و?كذا|و?كذلك):?\s*((?:«[^«»]+»|\{[^{}]+\}(?!\s*\[[^\]٠-٩]))(?:\s*\[[٠-٩]+\])?(?:\s*(?:الأول|الثاني))?(?:\s*،\s*و\s*«[^«»]+»(?!\s*(?:على|لمن|إن|ليس|بوقف|لا)))*)/g;
  const found: { at: number; end: number; quotes: [string, number | null, Occurrence][]; like: boolean }[] = [];
  for (const m of text.matchAll(run)) {
    const quotes = [...m[0].matchAll(new RegExp(REF + `(?:\\s*(${NTH})(?=\\s*،))?`, "g"))].map((q): [string, number, Occurrence] => [q[1], toInt(q[2]), occurrence(q[3])]);
    found.push({ at: m.index, end: m.index + m[0].length, quotes, like: false });
  }
  for (const m of text.matchAll(like)) {
    const quotes = [...m[1].matchAll(/(?:«([^«»]+)»|\{([^{}]+)\})(?:\s*\[([٠-٩]+)\])?(?:\s*(الأول|الثاني))?/g)].map(
      (q): [string, number | null, Occurrence] => [q[1] ?? q[2], q[3] ? toInt(q[3]) : null, occurrence(q[4])],
    );
    const end = m.index + m[0].length;
    const same = found.findIndex((f) => !f.like && f.at < end && f.end > m.index);
    if (same >= 0) {
      if (found[same].at < m.index) continue; // «{…} [٨٠]، وكذا {…} [٨٠]»: one run already
      found.splice(same, 1);
    }
    found.push({ at: m.index, end, quotes, like: true });
  }
  found.sort((a, b) => a.at - b.at);
  const out: Stop[] = [];
  const lead = LEAD_RULING.find(([p]) => p.test(text))?.[1];
  let last: Ruling = { grades: [], conditional: false };
  found.forEach((f, i) => {
    const { nth, ...own } = rulingOf(text.slice(f.end, found[i + 1]?.at));
    if (!i && lead && !own.grades.length) own.grades = [lead];
    if (i && !f.like && !own.grades.length) return; // only mentioned
    if (f.like && !last.grades.length) return;
    const ruling = f.like && !own.grades.length ? { grades: last.grades, conditional: last.conditional } : own;
    const aside = i > 0 && !f.like;
    if (aside && /(?:^|[\s،؛(])[وف]?(?:إن|لمن|إذا|فيكون|فمن|من قرأ)\s/.test(text.slice(found[0].end, f.at))) ruling.conditional = true;
    for (const [k, [quote, ayah, n]] of f.quotes.entries()) {
      out.push({ quote: quote.trim(), ayah, nth: n ?? (k === f.quotes.length - 1 ? occurrence(nth) : undefined), ...ruling, ...(aside && { aside }) });
    }
    last = ruling;
  });
  return out;
}

// ---------- where they are ----------

/** A stop on its words: one stops after the last of them. */
export type Place = [ayah: number, from: number, to: number];

export interface PlacedStop extends Ruling {
  place: Place;
}

export interface ManarItem extends Paragraph {
  stops: PlacedStop[];
}

/** Every place of a quote among an ayah's words, in order. */
function placesIn(quote: string, words: string[], strict: boolean): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < words.length; ) {
    const at = matchHeadword(quote, words.slice(i), 0, strict);
    if (!at) break;
    out.push([at[0] + i, at[1] + i]);
    i += at[0] + 1;
  }
  return out;
}

const letters = (s: string) => s.replace(/[^\u0621-\u0652\u0670\u0671 ]/g, " ").replace(/\s+/g, " ").trim();

/** Whether place a comes before b. */
const before = (a: Place, b: Place) => a[0] < b[0] || (a[0] === b[0] && a[2] < b[2]);

/**
 * Puts each paragraph's stops on the ayahs' words. A numbered quote is looked for in its ayah, from
 * the stop before it on (the book follows the ayahs' order), or in the ayah he means («الثاني»); then,
 * for a misprinted number, in the ayahs beside it. One «ومثله» adds has no number: it is taken only if
 * it lies after the stop before it and not past the next paragraph's first, and is otherwise left in
 * the text (`left`). `byHand` ("page:quote" as the book has it) sets the places this cannot find.
 */
export function placeManar(paragraphs: Paragraph[], quran: QuranWords, byHand: Record<string, Place | Place[] | null> = {}) {
  const items: ManarItem[] = [];
  const unplaced: string[] = [];
  const left: string[] = [];
  const moved: string[] = [];
  const used = new Set<string>();
  // The numbered stops first: they bound where the others may be.
  const all = paragraphs.map((p) => ({ p, stops: stopsOf(p.text) }));
  const places = all.map(({ stops }) => stops.map((): Place[] => []));
  const texts = paragraphs.map((p) => p.text);
  let cursor: Place = [0, 0, -1];
  let surah = 0;
  all.forEach(({ p, stops }, i) => {
    if (p.surah !== surah) {
      surah = p.surah;
      cursor = [0, 0, -1];
    }
    stops.forEach((s, k) => {
      const key = `${p.page}:${s.quote}`;
      if (key in byHand) {
        used.add(key);
        const h = byHand[key];
        places[i][k] = !h ? [] : Array.isArray(h[0]) ? (h as Place[]) : [h as Place];
        if (places[i][k].length) cursor = places[i][k].at(-1)!;
        return;
      }
      if (!s.quote) {
        const last = quran.counts[surah - 1];
        const n = quran.of(surah, last)!.length - 1;
        places[i][k] = [[last, n, n]];
        return;
      }
      if (s.ayah === null) return;
      const q = letters(s.quote);
      const inAyah = (a: number, strict: boolean) => placesIn(q, quran.of(surah, a) ?? [], strict).map(([f, t]): Place => [a, f, t]);
      // From page 624 on Shamela's copy often drops the zero of a round number: «{…يُؤْمِنُونَ (١٠)} [١]».
      const round = s.ayah * 10;
      let hits = s.ayah < cursor[0] && round >= cursor[0] && round <= quran.counts[surah - 1] ? inAyah(round, true) : [];
      if (hits.length) {
        const at = p.text.indexOf(s.quote);
        const n = p.text.indexOf("]", at);
        texts[i] = `${texts[i].slice(0, n + texts[i].length - p.text.length)}٠${texts[i].slice(n + texts[i].length - p.text.length)}`;
      }
      if (!hits.length) hits = inAyah(s.ayah, true);
      if (!hits.length) hits = inAyah(s.ayah, false);
      if (!hits.length) {
        // A quote over the end of an ayah: its last words open the next.
        const parts = s.quote.replace(/\([٠-٩]*\)?/g, "").trim().split(/\s+/);
        for (let k = 1; k < parts.length && !hits.length; k++) hits = placesIn(letters(parts.slice(k).join(" ")), quran.of(surah, s.ayah) ?? [], true).filter(([f]) => f === 0).map(([f, t]): Place => [s.ayah!, f, t]);
      }
      if (!hits.length) {
        for (let d = 1; d <= 3 && !hits.length; d++) hits = [...inAyah(s.ayah - d, true), ...inAyah(s.ayah + d, true)].slice(0, 1);
        if (hits.length) moved.push(`${p.page} ${surah}:${s.ayah} «${s.quote}» -> ${hits[0][0]}`);
      }
      if (!hits.length) {
        unplaced.push(`${p.page} ${surah}:${s.ayah} «${s.quote}»`);
        return;
      }
      const pick =
        s.nth === "both" ? hits
        : s.nth === "second" && hits[1] ? [hits[1]]
        : s.nth === "third" && hits[2] ? [hits[2]]
        : s.nth === "first" ? [hits[0]]
        : [hits.find((h) => before(cursor, h)) ?? hits[0]];
      places[i][k] = pick;
      cursor = pick.at(-1)!;
    });
  });
  all.forEach(({ p, stops }, i) => {
    const next = places.slice(i + 1).find((_, k) => all[i + 1 + k].stops.length)?.find((x) => x.length)?.[0];
    const limit: Place = next && all[i + 1].p.surah === p.surah ? next : [quran.counts[p.surah - 1], 0, Infinity];
    let from: Place | undefined;
    const placed: PlacedStop[] = [];
    stops.forEach((s, k) => {
      if (s.ayah === null && !places[i][k].length && !(`${p.page}:${s.quote}` in byHand) && from) {
        const after = from;
        const end = stops.findIndex((_, j) => j > k && places[i][j].length);
        const bound = end >= 0 && before(after, places[i][end][0]) ? places[i][end][0] : limit;
        const hits: Place[] = [];
        for (const strict of [true, false]) {
          for (let a = after[0]; a <= bound[0] && !(hits.length && !strict); a++) {
            for (const [f, t] of placesIn(letters(s.quote), quran.of(p.surah, a) ?? [], strict)) {
              const at: Place = [a, f, t];
              if (before(after, at) && before(at, bound)) hits.push(at);
            }
          }
        }
        const hit = s.nth === "second" ? (hits[1] ?? hits[0]) : hits[0];
        if (hit) places[i][k] = [hit];
        else left.push(`${p.page} ${p.surah}:${after[0]} «${s.quote}»`);
      }
      for (const place of places[i][k]) {
        // The same words ruled on twice in a paragraph: the first ruling is the paragraph's own.
        if (!placed.some((x) => x.place[0] === place[0] && x.place[2] === place[2])) placed.push({ place, grades: s.grades, conditional: s.conditional });
        from = place;
      }
    });
    items.push({ ...p, text: clean(p.opening ? `${texts[i]}\n${p.opening}` : texts[i]), stops: placed });
  });
  // A place ruled on in passing that has a paragraph of its own is left to it.
  const own = new Set(all.flatMap(({ p, stops }, i) => stops.flatMap((s, k) => (s.aside ? [] : places[i][k].map((x) => `${p.surah}:${x[0]}:${x[2]}`)))));
  items.forEach((item, i) => {
    const asides = new Set(all[i].stops.flatMap((s, k) => (s.aside ? places[i][k].map((x) => `${x[0]}:${x[2]}`) : [])));
    item.stops = item.stops.filter(({ place: [a, , to] }) => !(asides.has(`${a}:${to}`) && own.has(`${item.surah}:${a}:${to}`)));
  });
  const unused = Object.keys(byHand).filter((k) => !used.has(k));
  return { items, unplaced, left, moved, unused };
}

export function applyFixes(pages: ManarPage[], fixes: TextFix[]): ManarPage[] {
  const out = pages.map((p) => ({ ...p, lines: [...p.lines] }));
  for (const f of fixes) {
    const lines = out.find((p) => p.id === f.page)?.lines;
    const at = lines?.findIndex((l) => l.includes(f.from)) ?? -1;
    if (at < 0) throw new Error(`manar page ${f.page}: «${f.from}» is not there`);
    lines!.splice(at, 1, ...lines![at].replace(f.from, () => f.to).split("\n"));
  }
  return out;
}

// ---------- the committed file ----------

export type ManarStop = [ayah: number, from: number, to: number, grades: Grade[], conditional: 0 | 1];
/** A paragraph of the book: its stops, its text, and its page (Shamela's id, and as printed). */
export type ManarEntry = [surah: number, stops: ManarStop[], text: string, page: number, printed: number];

export interface ManarFile {
  source: SourceInfo;
  entries: ManarEntry[];
}
