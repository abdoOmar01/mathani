import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { RIWAYAT as SETTINGS_RIWAYAT } from "../src/lib/prefs.ts";
import { READER_OF } from "./qiraat.ts";
import {
  HAFS_FILE,
  RIWAYAT,
  alignRiwaya,
  alignWords,
  applyTextFixes,
  ayahsOf,
  divisionsOf,
  layoutOf,
  linesOnPage,
  mergesInto,
  numbersOf,
  qunbulMushaf,
  readMushaf,
  readingKey,
  riwayaPath,
  sameReading,
  TEXT_FIXES,
  withSakt,
  type Mushaf,
} from "./riwayat.ts";

test("the reading setting offers Hafs and the riwayat of the pipeline that are not only compared, each a known rawi", () => {
  assert.deepEqual(
    SETTINGS_RIWAYAT.map((r) => r.id),
    ["hafs", ...RIWAYAT.filter((r) => !r.compared).map((r) => r.key)],
  );
  for (const r of RIWAYAT) assert.ok(READER_OF[r.rawi], r.rawi);
});

test("readingKey: a riwaya's way of writing is not a reading", () => {
  const same = (a: string, b: string) => assert.equal(readingKey(a), readingKey(b), `${a} / ${b}`);
  const differ = (a: string, b: string) => assert.notEqual(readingKey(a), readingKey(b), `${a} / ${b}`);
  same("ٱلَّذِينَ", "ࡰ۬لذِينَ"); // wasl alef, the lam's shadda
  same("فَقَدۡ", "فَقَد"); // sukun left out
  same("مِّن", "مِن"); // a letter merged into from the word before
  same("لِلَّهِ", "لِلهِ");
  same("أَنزَلۡنَآ", "ࡰنزَلْنَآ"); // the alef carrying a hamza
  same("كُلࣰّا", "كُلّاࣰ"); // where tanwin sits
  same("قَدِيرُۢ", "قَدِيرٌ"); // iqlab
  same("وَهُدࣰى", "وَهُدىࣰ");
  same("هُدࣰى", "هُدٗى"); // Qunbul's file: open tanwin in the older code points
  same("غَمَّۢا", "غَمّاَۢ"); // iqlab, with a shadda
  same("كَافِرِۭ", "كَافِرِۢ");
  same("شَيۡـࣰٔا", "شَيْـٔاࣰ"); // a hamza on a tatweel
  same("سَيِّئًا", "سَيِّئاً");
  same("وَٱلَّذِينَ", "وَالذِينَ"); // the lam's shadda after a prefix
  same("لَلَّذِينَ", "لَلذِينَ");
  same("لِلَّذِينَ", "لِّلَّذِينَ"); // merged into from the word before
  same("ءَامَنَ", "اٰمَنَ"); // Warsh's hamza, left to the colours of print
  same("فَسَوَّىٰهُنَّ", "فَسَوَّيٰهُنَّ"); // Qalun's alef on a ya
  differ("مَٰلِكِ", "مَلِكِ"); // a long vowel
  differ("هُزُوࣰا", "هُزُؤاࣰ"); // a hamza on waw
  differ("يُؤۡمِنُونَ", "يُومِنُونَ"); // ibdal
  differ("لَكُمۡ", "لَكُمُۥ"); // sila of mim al-jam'
  differ("وَإِذۡ", "وَإِذَ"); // naql
  differ("مُوسَىٰ", "مُوسٜىٰ"); // imala
  differ("ٱلۡمَيِّتِ", "ٱلۡمَيۡتِ");
  differ("ٱشۡتَرَىٰهُ", "ࡴٜشْتَرٜيٰهُ"); // taqlil
  differ("وَهُوَ", "وَهْوَ");
  differ("وَبِٱلۡأٓخِرَةِ", "وَبِالَاخِرَةِ"); // naql
  differ("أَلَآ", "ࡶَلَآ"); // the second hamza eased or changed: a dot on the alef
  differ("أَوۡ", "\u0627\u06EC\u064E\u0648\u06E1"); // al-Duri's and Qunbul's fonts: the dot right on the alef, «اَ۬وۡ»
  differ("إِلَىٰ", "\u0627\u06EA\u0650\u0644\u064E\u0649\u0670"); // under it, «اِ۪لَىٰ»
  same("ࡶَلَا", "\u0627\u06EC\u064E\u0644\u064E\u0627"); // the same eased hamza in two fonts
  same("ࡹِلَىٰ", "\u0627\u06EA\u0650\u0644\u064E\u0649\u0670");
  same("ٱلسُّفَهَآءُ", "\u0627\u064F\u06EC\u0644\u0633\u0651\u064F\u0641\u064E\u0647\u064E\u0627\u0653\u0621\u064F"); // al-Duri's hamzat al-wasl: its vowel before the dot
  differ("وَيَبۡصُۜطُ", "وَيَبۡصُطُ"); // the small sin: read with sin
  same("وَيَبۡصُۜطُ", "وَيَبۡسُطُ");
  differ("صِرَٰطَ", "صِۜرَٰطَ");
  differ("أَن", "إِن"); // the hamza's vowel
  differ("دَأَبࣰا", "دَأۡبࣰا");
  differ("يَأۡجُوجَ", "يَاجُوجَ"); // a hamza on an alef, and its ibdal
  same("ٱذۡكُرُواْ", "\u0878\u064Eذۡكُرُواْ"); // Quran.ws's hamzat al-wasl forms, «ࡸَذۡكُرُواْ»
  same("وَٱلَّذِينَ", "وَ\u0871لَّذِينَ"); // al-Susi's, bare
  same("ٱسۡجُدُواْ", "\u0627\u0650\u06DFسۡجُدُواْ"); // al-Duri's, «اِ۟سۡجُدُواْ»
  same("أَنتَ", "\u0870نتَ"); // Warsh's hamza after naql, «ࡰنتَ»
  same("أَءِنَّكَ".replace("ءِ", "\u0887"), "\u0623\u064E\u06DFنَّكَ"); // Qunbul's eased second hamza, «أَ۟نَّكَ»
  same("قَالُوا۟", "قَالُواْ"); // an alef never read, as each mushaf marks it
  differ("لَآ", "لَاْ"); // Qunbul's «لَاْ أُقۡسِمُ»: «لَأُقۡسِمُ»
  same("نُـۨجِي", "نُنجِي"); // a small nun, read
  same("ءَاتَىٰنِۦَ", "ءَاتَيٰنِ\u08C9َ"); // Quran.ws's small ya
  same("ٱلسَّيِّيِٕ", "ࡰ۬لسَّيِّئِےۖ"); // Qalun's ya, the hamza's seat at the end
  differ("ٱلَّٰٓـِٔي", "ࡲ۬لَّٰٓئِے"); // there, Qalun's «ٱلَّٰٓءِ» without the ya
  differ("أَئِمَّةَ", "أَىٜمَّةَ"); // the second hamza eased, on a ya
  same("أَىٜمَّةَ", "أَى۪مَّةَ"); // in two fonts
  differ("خَطِيٓـَٔـٰتِهِمۡ", "خَطِيٓـَٔتِهِمۡ"); // the alef after a hamza on a tatweel…
  same("خَطِيٓـَٔـٰتِهِمۡ", "خَطِيٓـَٰٔتِهِمۡ"); // …or before it, in the marks' order
  differ("مَّرۡقَدِنَاۜ", "مَّرۡقَدِنَا"); // Hafs's sakt
});

test("readingKey with the word before: a shadda that starts a word is a merging only after a letter that merges", () => {
  assert.ok(mergesInto("إِذ", "ت")); // al-Susi's «إِذ تَّلَقَّوۡنَهُۥ»: a bare letter, merged
  assert.ok(!mergesInto("وَلَآ", "ت")); // al-Bazzi's «وَلَا تَّعَاوَنُواْ»: after a vowel, his own shadda
  assert.ok(!mergesInto("أَن", "ت")); // «أَن تَّوَلَّوۡهُمۡ»: a nun hidden, not merged
  assert.ok(mergesInto("مِن", "ر"));
  assert.ok(mergesInto("هُدࣰى", "ل")); // a tanwin, with its alef
  assert.ok(mergesInto("عَدُوࣰّا", "ل")); // and with its letter's own shadda
  assert.ok(!mergesInto("ثُمَّ", "ل"));
  assert.ok(!sameReading("تَعَاوَنُواْ", "تَّعَاوَنُواْ", "وَلَا", "وَلَآ"));
  assert.ok(sameReading("تَلَقَّوۡنَهُۥ", "تَّلَقَّوۡنَهُۥ", "إِذۡ", "إِذ"));
});

test("sameReading: an alef read in waqf only, against a bare one (either) and one with a madd sign (read in wasl)", () => {
  assert.ok(sameReading("أَنَا۠", "أَنَا")); // Qalun's font writes it bare everywhere
  assert.ok(!sameReading("أَنَا۠", "أَنَآ")); // Warsh's «أَنَآ أُحۡيِۦ»
  assert.ok(!sameReading("ٱلظُّنُونَا۠", "ٱلظُّنُونَ"));
});

test("withSakt: Hafs's sakt from the marks, but not before the letter it ends with", () => {
  const m = mushaf("hafs", ["مَّرۡقَدِنَا", "هَٰذَا", "مَالِيَهۡ", "هَلَكَ"], [0], { total: 4 }, [[0, 1], [2, 1]]);
  m.mark_types = [{ kind: "waqf", side: "after", sign: "ۖ" }, { kind: "waqf", side: "after", sign: "ۜ" }];
  assert.deepEqual(withSakt(m), ["مَّرۡقَدِنَاۜ", "هَٰذَا", "مَالِيَهۡ", "هَلَكَ"]);
});

test("sameReading: the opening letters, written without vowels in Hafs, by their letters", () => {
  assert.ok(sameReading("الٓمٓ", "أَلَٓمِّٓ"));
  assert.ok(!sameReading("الٓمٓ", "أَلَٓمِّٓصٓ"));
  assert.ok(!sameReading("مَٰلِكِ", "مَلِكِ"));
  assert.ok(!sameReading("", "وَ")); // a word Hafs does not have
});

/** A tiny mushaf: surah 1 of three ayahs. */
function mushaf(key: string, words: string[], ayahStarts: number[], numbering: Partial<Mushaf["numbering"]> = {}, marks: Mushaf["marks"] = []): Mushaf {
  return {
    mushaf: { key },
    numbering: { total: 6, missing: [], written_joined: [], ...numbering },
    words,
    surah_starts: [0],
    ayah_starts: ayahStarts,
    surahs: [{ number: 1, ayah_count: ayahStarts.length, first_ayah: 0 }],
    marks,
    mark_types: [{ kind: "waqf", side: "after", sign: "ۖ" }],
  };
}

test("numbersOf: missing numbers and joined words", () => {
  const m = mushaf("x", ["a", "bc", "e", "f"], [0], { total: 6, missing: [4], written_joined: [{ position: 1, numbers: [2, 3] }] });
  assert.deepEqual(numbersOf(m), [
    [1, 1],
    [2, 3],
    [5, 5],
    [6, 6],
  ]);
  assert.throws(() => numbersOf(mushaf("y", ["a"], [0])), /end at number 1/);
});

test("ayahsOf: an unnumbered basmala is ayah 0", () => {
  const m = mushaf("x", ["b1", "b2", "a", "b"], [2, 3]);
  m.surahs[0].first_ayah = 0;
  assert.deepEqual(ayahsOf(m), [
    [1, 0],
    [1, 0],
    [1, 1],
    [1, 2],
  ]);
});

test("alignRiwaya: words on Hafs ayahs, the riwaya's own ends, and the differences", () => {
  // Hafs: ayah 1 = numbers 1–2, ayah 2 = 3–4, ayah 3 = 5–6.
  const hafs = mushaf("hafs", ["بِسۡمِ", "مَٰلِكِ", "قَالَ", "لَكُمۡ", "هُزُوࣰا", "قَالُواْ"], [0, 2, 4]);
  // The riwaya counts ayahs 1–2 of Hafs as its first, and writes some words its own way.
  const other = mushaf("other", ["بِسْمِ", "مَلِكِ", "قَالَ", "لَكُمُۥ", "هُزُؤاࣰ", "قَالُواْ"], [0, 4], {}, [[3, 0]]);
  assert.deepEqual(alignRiwaya(hafs, other), [
    { surah: 1, ayah: 1, words: ["بِسْمِ", "مَلِكِ"], ends: [], diffs: [[1, "مَٰلِكِ"]] },
    { surah: 1, ayah: 2, words: ["قَالَ", "لَكُمُۥۖ"], ends: [[1, 1]], diffs: [[1, "لَكُمۡ"]] },
    { surah: 1, ayah: 3, words: ["هُزُؤاࣰ", "قَالُواْ"], ends: [[1, 2]], diffs: [[0, "هُزُوࣰا"]] },
  ]);
});

test("alignWords: each word's own ayah, its Hafs words, and a word Hafs does not have", () => {
  const hafs = mushaf("hafs", ["بِسۡمِ", "مَٰلِكِ", "قَالَ", "لَكُمۡ", "هُزُوࣰا", "قَالُواْ"], [0, 2, 4], { total: 7, missing: [5] });
  const other = mushaf("other", ["بِسْمِ", "مَلِكِ", "قَالَ", "لَكُمْ", "وَ", "هُزُوࣰا", "قَالُواْ"], [0, 5], { total: 7 });
  const words = alignWords(hafs, other);
  assert.deepEqual(
    words.map((w) => [w.ayah, w.end, w.hafsAyah, w.hafsFrom, w.hafsTo, w.hafs]),
    [
      [1, 0, 1, 0, 0, null],
      [1, 0, 1, 1, 1, "مَٰلِكِ"],
      [1, 0, 2, 0, 0, null],
      [1, 0, 2, 1, 1, null],
      [1, 1, 2, -1, -1, ""], // not in Hafs: with the word before, read differently
      [2, 0, 3, 0, 0, null],
      [2, 2, 3, 1, 1, null],
    ],
  );
  assert.deepEqual(alignRiwaya(hafs, other, words)[1].diffs, [[2, ""]]);
});

test("alignWords: a Hafs word the riwaya does not have goes with its next word («فَإِنَّ ٱللَّهَ ٱلۡغَنِيُّ»)", () => {
  const hafs = mushaf("hafs", ["فَإِنَّ", "ٱللَّهَ", "هُوَ", "ٱلۡغَنِيُّ"], [0], { total: 4 });
  const other = mushaf("other", ["فَإِنَّ", "ٱللَّهَ", "ٱلۡغَنِيُّ"], [0], { total: 4, missing: [3] });
  assert.deepEqual(
    alignWords(hafs, other).map((w) => [w.hafsFrom, w.hafsTo, w.hafs]),
    [
      [0, 0, null],
      [1, 1, null],
      [2, 3, "هُوَ ٱلۡغَنِيُّ"],
    ],
  );
});

test("qunbulMushaf: Qunbul's words on al-Bazzi's numbers, pages and lines", () => {
  const bazzi: Mushaf = {
    ...mushaf("bazzi", ["أَوۡأَمِنَ", "مَا", "لِيَ", "لَا"], [0, 1], { total: 5, written_joined: [] }),
    page_starts: [0, 1],
    line_starts: [0, 1, 3],
  };
  // «أَوۡأَمِنَ» one number of al-Bazzi's, two words of Qunbul's; «مَا لِيَ» two, one.
  bazzi.numbering.missing = [2];
  const q = qunbulMushaf(bazzi, [
    { sura_no: 1, aya_no: 1, aya_text: "أَوۡ أَمِنَ ١" },
    { sura_no: 1, aya_no: 2, aya_text: "۞\u00A0مَالِيَ لَاۖ ٢" },
  ]);
  assert.deepEqual(q.words, ["أَوۡ أَمِنَ", "مَالِيَ", "لَاۖ"]);
  assert.deepEqual(numbersOf(q), [
    [1, 1],
    [3, 4],
    [5, 5],
  ]);
  assert.deepEqual([q.ayah_starts, q.page_starts, q.line_starts], [[0, 1], [0, 1], [0, 1, 2]]);
  assert.throws(() => qunbulMushaf(bazzi, [{ sura_no: 1, aya_no: 1, aya_text: "أَوۡ ١" }]), /1 ayahs, al-Bazzi has 2/);
});

test("layoutOf: a surah's name and basmala before its first line, and the lines on each page", () => {
  const words = Array.from({ length: 40 }, (_, i) => `w${i}`);
  const m: Mushaf = {
    ...mushaf("x", words, [0]),
    surah_starts: [0, 10],
    surahs: [
      { number: 1, ayah_count: 1, first_ayah: 0 },
      { number: 2, ayah_count: 1, first_ayah: 1 },
    ],
    ayah_starts: [0, 10],
    // Page 1: the surah name and 7 lines of al-Fatiha; page 2: name, basmala and 6 lines.
    page_starts: [0, 7, 13],
    line_starts: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, ...Array.from({ length: 15 }, (_, i) => 13 + i)],
  };
  const pages = layoutOf(m);
  assert.deepEqual(pages[0][0], { kind: "surah_name", surah: 1 });
  assert.deepEqual(pages[0][1], { kind: "text", first: 0, last: 0 });
  assert.deepEqual(
    pages[1].map((l) => l.kind),
    ["text", "text", "text", "surah_name", "basmala", "text", "text", "text"],
  );
  assert.deepEqual(pages[1][4], { kind: "basmala", surah: 2 });
  assert.deepEqual(pages[2].at(-1), { kind: "text", first: 27, last: 39 });
  assert.throws(() => layoutOf({ ...m, page_starts: [0, 8, 13] }), /page 1 has 9 lines/);
});

const have = [HAFS_FILE.key, ...RIWAYAT.map((r) => r.key), "bazzi"].every((k) => existsSync(riwayaPath(k)));

test("the real mushafs: every page with its lines, the divisions, and Qunbul on al-Bazzi's", { skip: !have && "data/raw/riwayat not downloaded" }, () => {
  const hafs = readMushaf(HAFS_FILE.key);
  for (const key of [HAFS_FILE.key, ...RIWAYAT.map((r) => r.key)]) {
    const m = readMushaf(key);
    const pages = layoutOf(m);
    assert.equal(pages.length, 604, key);
    pages.forEach((p, i) => assert.equal(p.length, linesOnPage(i + 1), `${key} page ${i + 1}`));
    const d = divisionsOf(m, hafs);
    assert.deepEqual([d.juz.length, d.hizb.length, d.part.length], [30, 60, 60 * d.parts], key);
    // Each juz starts a hizb, and each hizb a quarter (or eighth): one mark on the page for each.
    assert.ok(d.juz.every((p, i) => p === d.hizb[2 * i]) && d.hizb.every((p, i) => p === d.part[i * d.parts]), `${key} divisions`);
  }
  const qunbul = readMushaf("qunbul");
  assert.equal(qunbul.ayah_starts.length, 6220);
  assert.deepEqual(qunbul.page_starts!.map((p) => ayahsOf(qunbul)[p]), readMushaf("bazzi").page_starts!.map((p) => ayahsOf(readMushaf("bazzi"))[p]));
});

test("a text fix replaces only the word it names, and stops on a release that changed it", () => {
  const fix = TEXT_FIXES[0];
  const words = Array.from({ length: fix.position + 2 }, () => "x");
  words[fix.position] = fix.from;
  const m = { mushaf: { key: fix.riwaya }, words } as Mushaf;
  assert.equal(applyTextFixes(m).words[fix.position], fix.to);
  assert.equal(applyTextFixes(m).words[fix.position + 1], "x");
  assert.equal(m.words[fix.position], fix.from); // the file's own words are not changed
  assert.throws(() => applyTextFixes({ ...m, words: words.map(() => "x") }), /check TEXT_FIXES/);
  const other = { ...m, mushaf: { key: "hafs" } };
  assert.equal(applyTextFixes(other), other); // a mushaf with no fixes is returned as it is
});

// The mushafs that write hamzat al-wasl with the vowel before it (Arabic Extended-B alefs): fatha
// above, damma in the middle, kasra below. After a tanwin any (its nun takes the vowel).
const SILA: Record<string, string> = { "\u0870": "a", "\u0871": "a", "\u0872": "u", "\u0873": "u", "\u0874": "i" };
const VOWEL: Record<string, string> = { "\u064E": "a", "\u064F": "u", "\u0650": "i", "\u065C": "a", "\u06EA": "a" };
const TANWIN = /[\u064B-\u064D\u08F0-\u08F2]/;
/** Where the vowel is not the last word's: the opening letters read in wasl («الٓمٓ ٱللَّهُ», Warsh's «الٓمٓ أَحَسِبَ»). */
const SILA_AFTER_LETTERS = /[\u0653]$/;

test("the real mushafs: each hamzat al-wasl's sign follows the vowel before it", { skip: !have && "data/raw/riwayat not downloaded" }, () => {
  for (const key of ["qalun", "warsh", "susi"]) {
    const m = readMushaf(key);
    const starts = new Set(m.surah_starts);
    const wrong: string[] = [];
    let checked = 0;
    m.words.forEach((w, p) => {
      const sila = SILA[w[0]];
      if (!sila || starts.has(p)) return;
      const prev = m.words[p - 1];
      if (SILA_AFTER_LETTERS.test(prev)) return;
      checked++;
      const last = [...prev].reverse().find((c) => VOWEL[c] || TANWIN.test(c));
      if (!last || !(TANWIN.test(last) || VOWEL[last] === sila)) wrong.push(`${p}: «${prev} ${w}»`);
    });
    assert.ok(checked > 7000, `${key}: ${checked} checked`);
    assert.deepEqual(wrong, [], key);
  }
});
