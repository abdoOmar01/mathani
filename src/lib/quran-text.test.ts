import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { arNum, ayahHref, hafsWord, hizbLabel, quotation, rangeLabel, recitedLabel, surahHref, tajweedRuns, tokenize } from "./quran-text.ts";

describe("tokenize", () => {
  test("numbers words and attaches pause marks to the word before them", () => {
    assert.deepEqual(tokenize("ذَٰلِكَ ٱلْكِتَـٰبُ لَا رَيْبَ ۛ فِيهِ ۛ"), [
      { kind: "word", text: "ذَٰلِكَ", index: 0 },
      { kind: "word", text: "ٱلْكِتَـٰبُ", index: 1 },
      { kind: "word", text: "لَا", index: 2 },
      { kind: "word", text: "رَيْبَ", index: 3 },
      { kind: "waqf", code: "ۛ", afterWord: 3 },
      { kind: "word", text: "فِيهِ", index: 4 },
      { kind: "waqf", code: "ۛ", afterWord: 4 },
    ]);
  });
  test("keeps rub and sajda signs out of the word count", () => {
    const t = tokenize("۞ إِنَّ ٱلَّذِينَ عِندَ رَبِّكَ ۩");
    assert.deepEqual(t[0], { kind: "rub" });
    assert.deepEqual(t.at(-1), { kind: "sajda" });
    assert.equal(t.filter((x) => x.kind === "word").length, 4);
  });
  test("ignores repeated spaces", () => {
    assert.equal(tokenize("قُلْ  هُوَ ").length, 2);
  });
});

describe("labels and links", () => {
  test("Arabic-Indic digits", () => assert.equal(arNum(604), "٦٠٤"));
  test("hizb quarters", () => {
    assert.equal(hizbLabel(1), "الحزب ١");
    assert.equal(hizbLabel(2), "ربع الحزب ١");
    assert.equal(hizbLabel(7), "نصف الحزب ٢");
    assert.equal(hizbLabel(240), "ثلاثة أرباع الحزب ٦٠");
  });
  test("reader links", () => {
    assert.equal(surahHref(18, 293), "/page/293#s18");
    assert.equal(ayahHref(2, 255, 42), "/page/42#s2a255");
  });
});

describe("hafsWord", () => {
  test("swaps Tanzil's round zero for the Madinah font's, only where present", () => {
    assert.equal(hafsWord("كَفَرُوا۟"), "كَفَرُوا\u06E0");
    assert.equal(hafsWord("قُلْ"), undefined);
  });

  test("writes iqlab tanween as a single haraka before its small meem", () => {
    assert.equal(hafsWord("شِقَاقٍ\u06ED"), "شِقَاقِ\u06ED"); // 2:176
    assert.equal(hafsWord("أَلِيمٌ\u06E2"), "أَلِيمُ\u06E2"); // 2:10
    assert.equal(hafsWord("سَمِيعًۢا"), "سَمِيعَۢا");
    assert.equal(hafsWord("وَٱلَّذِينَ"), undefined);
    assert.equal(hafsWord("بَعِيدٍ"), undefined); // tanween without iqlab stays
  });

  test("writes the Complex's open tanween (U+08F0–U+08F2) as the Madinah font's own codes", () => {
    assert.equal(hafsWord("مُنَزَّلࣱ"), "مُنَزَّلٞ"); // 6:114, open dammatan
    assert.equal(hafsWord("عُمُرࣰا"), "عُمُرٗا"); // open fathatan
    assert.equal(hafsWord("يَهُودِيࣰّا"), "يَهُودِيٗ\u0651ا"); // 3:67, the shadda kept after it
    assert.equal(hafsWord("بِقَدَرࣲ مَّا"), "بِقَدَرٖ مَّا"); // open kasratan, several words
  });
});

describe("tajweedRuns", () => {
  test("colours the rule's letters, across words, the first-listed rule winning an overlap", () => {
    // «سِنَةٌ وَلَا»: idgham from the tanween of ة into و; «لَآ»: a munfasil madd on «َآ».
    const words = ["سِنَةٌ", "وَلَا", "لَآ"];
    assert.deepEqual(
      tajweedRuns(
        [
          ["idgham_ghunnah", 0, 1, 3, 0],
          ["madda_munfasil", 2, 2, 1, 2],
          ["madda_normal", 2, 2, 2, 2],
          ["unknown", 0, 0, 0, 0],
        ],
        words,
      ),
      { 0: [[3, 6, "idgham_ghunnah"]], 1: [[0, 1, "idgham_ghunnah"]], 2: [[1, 3, "madda_munfasil"]] },
    );
  });
});

describe("quoted ayahs", () => {
  const baqara = (ayah: number) => ({ surah: "البقرة", ayah });
  test("names one ayah, several, and across surahs", () => {
    assert.equal(rangeLabel(baqara(255), baqara(255)), "البقرة: ٢٥٥");
    assert.equal(rangeLabel(baqara(255), baqara(257)), "البقرة: ٢٥٥–٢٥٧");
    assert.equal(rangeLabel({ surah: "الفلق", ayah: 5 }, { surah: "الناس", ayah: 2 }), "الفلق: ٥ – الناس: ٢");
  });
  test("names the ayahs being recited", () => {
    const araf = (ayah: number) => ({ surah: "الأعراف", ayah });
    assert.equal(recitedLabel(araf(6), araf(8)), "سورة الأعراف · الآيات ٦ إلى ٨");
    assert.equal(recitedLabel(araf(6), araf(7)), "سورة الأعراف · الآيتان ٦ و٧");
    assert.equal(recitedLabel(araf(6), araf(6)), "سورة الأعراف · الآية ٦");
    assert.equal(recitedLabel({ surah: "الفلق", ayah: 5 }, { surah: "الناس", ayah: 2 }), "من الفلق ٥ إلى الناس ٢");
  });
  test("puts the reference after the text, with the riwaya when it is not Hafs", () => {
    assert.equal(quotation("نص", "البقرة: ٢"), "نص ﴿البقرة: ٢﴾");
    assert.equal(quotation("نص ﴿٢﴾ نص ﴿٣﴾", "البقرة: ٢–٣", { several: true }), "نص ﴿٢﴾ نص ﴿٣﴾ [البقرة: ٢–٣]");
    assert.equal(quotation("نص", "البقرة: ٢", { riwaya: "ورش عن نافع" }), "نص ﴿البقرة: ٢﴾ برواية ورش عن نافع");
  });
});
