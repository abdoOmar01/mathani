// The khatma in portions as the mushaf is divided: by hizb and juz, or the seven days the Companions read it
// in. Where they start is by page, in each riwaya's mushaf (pipeline/khatma-portions.test.ts checks it against them).
import type { RiwayaKey } from "./prefs.ts"; // relative, so node --test can load this module
import { arNum } from "./quran-text.ts";

/** The page each hizb starts on: 11.5 is within page 11, 22 at the top of page 22. */
const HAFS = [
  1, 11.5, 22, 32, 42, 51.5, 62.5, 72.5, 82, 92.5, 102, 112.5, 121.5, 132, 142, 151, 162, 173, 182, 192.5, 201.5, 212, 222, 231.5, 242, 252, 262, 272.5, 282, 292.5,
  302, 312.5, 322, 332, 342, 352, 362, 371.5, 382, 392, 402, 413.5, 422, 431.5, 442, 451.5, 462, 472, 482, 491.5, 502.5, 513.5, 522, 531.5, 542, 553, 562, 572, 582, 591.5,
];
/** The other riwayat start a few of them elsewhere: by hizb. */
const but = (other: Record<number, number>) => HAFS.map((page, i) => other[i + 1] ?? page);
const HIZBS: Record<RiwayaKey, number[]> = {
  hafs: HAFS,
  warsh: but({ 7: 62, 10: 92, 12: 111.5, 16: 151.5 }),
  qalun: but({ 7: 62, 10: 92, 12: 111.5, 39: 382.5, 43: 422.5 }),
  duri: but({ 7: 62, 21: 202, 22: 212.5 }),
};

/**
 * The Companions' division, as Aws ibn Hudhayfa was told it (Abu Dawud 1393): three surahs, five, seven,
 * nine, eleven, thirteen, then from Qaf on. Al-Fatiha, not counted among them, is with the first. Each
 * starts on the same page in all the riwayat.
 */
const SEVENTHS: [page: number, first: string, last: string][] = [
  [1, "الفاتحة", "النساء"],
  [106.5, "المائدة", "التوبة"],
  [208, "يونس", "النحل"],
  [282, "الإسراء", "الفرقان"],
  [367, "الشعراء", "يس"],
  [446, "الصافات", "الحجرات"],
  [518, "ق", "الناس"],
];

/** A day's portion: a seventh, or so many hizbs. */
export type Portion = "seventh" | 1 | 2 | 4 | 6;
/** Those to choose from, with their days. */
export const PORTIONS: readonly { portion: Portion; days: number; about: string }[] = [
  { portion: "seventh", days: 7, about: "تحزيب الصحابة: ثلاث سور، ثم خمس، ثم سبع، ثم تسع، ثم إحدى عشرة، ثم ثلاث عشرة، ثم من ق إلى الناس" },
  { portion: 6, days: 10, about: "ثلاثة أجزاء كل يوم" },
  { portion: 4, days: 15, about: "جزءان كل يوم" },
  { portion: 2, days: 30, about: "جزء كل يوم" },
  { portion: 1, days: 60, about: "حزب كل يوم" },
];
export const isPortion = (p: unknown): p is Portion => PORTIONS.some((x) => x.portion === p);

const PAGES = 604;
/** The pages of each portion. One that starts within a page shares it with the one before. */
export function portionsOf(portion: Portion, riwaya: RiwayaKey): { from: number; to: number }[] {
  const starts = portion === "seventh" ? SEVENTHS.map(([page]) => page) : HIZBS[riwaya].filter((_, i) => i % portion === 0);
  return starts.map((page, i) => ({ from: Math.floor(page), to: i + 1 < starts.length ? Math.ceil(starts[i + 1]) - 1 : PAGES }));
}

/** What the portions first–last (from 0) are called: «الجزء ٥»، «الجزءان ٥ و٦»، «من المائدة إلى التوبة». */
export function portionName(portion: Portion, first: number, last = first): string {
  if (portion === "seventh") return `من ${SEVENTHS[first][1]} إلى ${SEVENTHS[last][2]}`;
  const [one, two, many] = portion === 1 ? ["الحزب", "الحزبان", "الأحزاب"] : ["الجزء", "الجزءان", "الأجزاء"];
  const each = portion === 1 ? 1 : portion / 2;
  const [a, b] = [first * each + 1, (last + 1) * each];
  return a === b ? `${one} ${arNum(a)}` : b === a + 1 ? `${two} ${arNum(a)} و${arNum(b)}` : `${many} ${arNum(a)}–${arNum(b)}`;
}
