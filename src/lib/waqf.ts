// الوقف والابتداء as the app shows it: al-Ashmuni's grades (pipeline/waqf.ts) and a paragraph's text.

/** His grades, best first, each with its rank among them (its colour: .waqf-grade in globals.css). */
export const GRADE_RANK: Record<string, "full" | "enough" | "good" | "allowed" | "none"> = {
  أتم: "full",
  تام: "full",
  أكفى: "enough",
  كاف: "enough",
  أحسن: "good",
  حسن: "good",
  أصلح: "allowed",
  صالح: "allowed",
  جائز: "allowed",
  "الوصل أولى": "none",
  أقبح: "none",
  قبيح: "none",
  "ليس بوقف": "none",
};

/** What he says of each in his introduction (his pages 25–28), in short, for the ayah page. */
export const GRADE_MEANINGS: [grade: string, meaning: string][] = [
  ["تام", "ما يحسن الوقف عليه والابتداء بما بعده، ولا يتعلق ما بعده بشيء مما قبله لا لفظًا ولا معنى."],
  ["كاف", "ما يحسن الوقف عليه والابتداء بما بعده، إلا أن له به تعلقًا ما من جهة المعنى؛ فهو منقطع لفظًا متصل معنى."],
  ["حسن", "ما يحسن الوقف عليه، ولا يحسن الابتداء بما بعده؛ لتعلقه به لفظًا."],
  ["صالح، جائز", "ما يجوز الوقف عليه وتركه، وهو دون الحسن في الرتبة."],
  ["قبيح", "ما اشتد تعلقه بما قبله لفظًا ومعنى."],
];

/**
 * A paragraph of the book as shown beside the words it rules on and their grades: without the quote it
 * opens with (when that is its only place there), and empty when nothing but the grade is left
 * («{…} [٣٤] تام.»).
 */
export function waqfNoteText(text: string): string {
  const head = /^(?:و |و?الوقف على:? ?)?\{[^{}]*\} ?\[[٠-٩، ]+\] ?،? ?/.exec(text)?.[0] ?? "";
  const rest = text.slice(head.length);
  if (/^و(?:كذا|على)? ?\{/.test(rest)) return text; // «{…} [١٨٤]، و {…} [١٨٤] كلها حسان»
  return rest.replace(/^(?:و|وعلى )?آخر(?: السورة|ها) /, "").replace(/[.،؛ ]+$/, "") in GRADE_RANK ? "" : rest;
}
