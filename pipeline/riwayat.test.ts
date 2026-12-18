import { test } from "node:test";
import assert from "node:assert/strict";
import { RIWAYAT as SETTINGS_RIWAYAT } from "../src/lib/prefs.ts";
import { READER_OF } from "./qiraat.ts";
import { RIWAYAT, alignRiwaya, ayahsOf, numbersOf, readingKey, sameReading, type Mushaf } from "./riwayat.ts";

test("the reading setting offers Hafs and the riwayat of the pipeline, each a known rawi", () => {
  assert.deepEqual(
    SETTINGS_RIWAYAT.map((r) => r.id),
    ["hafs", ...RIWAYAT.map((r) => r.key)],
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
  differ("مَٰلِكِ", "مَلِكِ"); // a long vowel
  differ("هُزُوࣰا", "هُزُؤاࣰ"); // a hamza on waw
  differ("يُؤۡمِنُونَ", "يُومِنُونَ"); // ibdal
  differ("لَكُمۡ", "لَكُمُۥ"); // sila of mim al-jam'
  differ("وَإِذۡ", "وَإِذَ"); // naql
  differ("مُوسَىٰ", "مُوسٜىٰ"); // imala
  differ("ٱلۡمَيِّتِ", "ٱلۡمَيۡتِ");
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
