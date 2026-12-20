import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { findSimilar, isCommon, parseKarmani, quoteSurahs, sharedPlaces, wordKey, type AyahWords } from "./mutashabihat.ts";

const words = (text: string) => text.split(" ");
const keys = (text: string) => words(text).map(wordKey);

// A few of Tanzil's names, enough for the tests (index = surah - 1).
const NAMES = ["الفاتحة", "البقرة", "آل عمران", "النساء", "المائدة", "الأنعام", "الأعراف"];

describe("wordKey", () => {
  test("drops vowels and marks, keeps the dagger alef as an alef", () => {
    assert.equal(wordKey("وَقَٰتِلُوا۟"), wordKey("وَقَاتِلُوا"));
    assert.notEqual(wordKey("قَٰتِلُوا۟"), wordKey("قَتَلُوا۟"));
    assert.equal(wordKey("عَلَىٰ"), "علي");
    assert.equal(wordKey("ٱلْكِتَـٰبَ"), "الكتاب");
  });

  test("common words, with or without their alefs", () => {
    assert.ok(isCommon(wordKey("ٱلَّذِينَ")));
    assert.ok(isCommon(wordKey("هَـٰذَا")));
    assert.ok(isCommon(wordKey("ذَٰلِكَ")));
    assert.ok(!isCommon(wordKey("ٱلْجَنَّةَ")));
  });
});

describe("sharedPlaces", () => {
  test("a word changed (2:60 / 7:160)", () => {
    const a = keys("فَقُلْنَا ٱضْرِب بِّعَصَاكَ ٱلْحَجَرَ فَٱنفَجَرَتْ مِنْهُ ٱثْنَتَا عَشْرَةَ عَيْنًا");
    const b = keys("أَنِ ٱضْرِب بِّعَصَاكَ ٱلْحَجَرَ فَٱنۢبَجَسَتْ مِنْهُ ٱثْنَتَا عَشْرَةَ عَيْنًا");
    const [p, ...rest] = sharedPlaces(a, b);
    assert.equal(rest.length, 0);
    assert.deepEqual(p.a, [1, 8]);
    assert.deepEqual(p.b, [1, 8]);
    assert.deepEqual(p.diffA, [4]);
    assert.deepEqual(p.diffB, [4]);
    assert.equal(p.same, 7);
  });

  test("و for ف and a word dropped (2:35 / 7:19)", () => {
    const a = keys("ٱسْكُنْ أَنتَ وَزَوْجُكَ ٱلْجَنَّةَ وَكُلَا مِنْهَا رَغَدًا حَيْثُ شِئْتُمَا وَلَا تَقْرَبَا");
    const b = keys("ٱسْكُنْ أَنتَ وَزَوْجُكَ ٱلْجَنَّةَ فَكُلَا مِنْ حَيْثُ شِئْتُمَا وَلَا تَقْرَبَا");
    const [p] = sharedPlaces(a, b);
    assert.deepEqual(p.diffA, [4, 5, 6]);
    assert.deepEqual(p.diffB, [4, 5]);
  });

  test("runs of two split by a word, when they are not common words (6:32 / 57:20)", () => {
    const a = keys("وَمَا ٱلْحَيَوٰةُ ٱلدُّنْيَآ إِلَّا لَعِبٌ وَلَهْوٌ وَلَلدَّارُ");
    const b = keys("ٱعْلَمُوٓا۟ أَنَّمَا ٱلْحَيَوٰةُ ٱلدُّنْيَا لَعِبٌ وَلَهْوٌ وَزِينَةٌ");
    const [p] = sharedPlaces(a, b);
    assert.deepEqual(p.a, [1, 5]);
    assert.deepEqual(p.diffA, [3]);
    assert.deepEqual(p.diffB, []);
  });

  test("not a place: common words only, or too short", () => {
    assert.deepEqual(sharedPlaces(keys("قَالَ إِنَّ ٱلَّذِينَ كَفَرُوا۟ سَوَآءٌ"), keys("قَالَ إِنَّ ٱلَّذِينَ ءَامَنُوا۟ وَعَمِلُوا۟")), []);
    assert.deepEqual(sharedPlaces(keys("فِى ٱلْأَرْضِ قَالُوٓا۟ إِنَّمَا"), keys("فِى ٱلْأَرْضِ قَالُوٓا۟ أَلَمْ")), []);
  });
});

describe("findSimilar", () => {
  test("a span repeated in three places or more is one group, not every pair", () => {
    const refrain = "فَبِأَىِّ ءَالَآءِ رَبِّكُمَا تُكَذِّبَانِ";
    const ayahs: AyahWords[] = [1, 2, 3, 4].map((a) => ({ surah: 55, ayah: a, words: words(refrain) }));
    const { pairs, groups } = findSimilar(ayahs);
    assert.equal(pairs.length, 0);
    assert.equal(groups.length, 1);
    assert.equal(groups[0].places.length, 4);
  });

  test("a near pair stays a pair", () => {
    const ayahs: AyahWords[] = [
      { surah: 2, ayah: 60, words: words("ٱضْرِب بِّعَصَاكَ ٱلْحَجَرَ فَٱنفَجَرَتْ مِنْهُ ٱثْنَتَا عَشْرَةَ عَيْنًا") },
      { surah: 7, ayah: 160, words: words("ٱضْرِب بِّعَصَاكَ ٱلْحَجَرَ فَٱنۢبَجَسَتْ مِنْهُ ٱثْنَتَا عَشْرَةَ عَيْنًا") },
    ];
    const { pairs, groups } = findSimilar(ayahs);
    assert.equal(pairs.length, 1);
    assert.equal(groups.length, 0);
    assert.deepEqual([pairs[0].x, pairs[0].y], [0, 1]);
  });
});

describe("al-Karmani", () => {
  test("splits items at the next number, and a surah heading starts a surah", () => {
    const pages = [
      { id: 1, printed: 70, lines: ["سُورَة الْبَقَرَة", "١ - قَوْله {وكلا} وَفِي ٢٠ موضعا", "قبله ٢ - قَوْله {فانفجرت}"] },
      { id: 2, printed: 71, lines: ["تتمة", "سُورَة الْأَعْرَاف", "٤ - قَوْله {فانبجست}"] },
    ];
    const { items, skipped } = parseKarmani(pages, NAMES);
    assert.deepEqual(items.map((i) => [i.seq, i.surah, i.page, i.text]), [
      [1, 2, 1, "قَوْله {وكلا} وَفِي ٢٠ موضعا قبله"],
      [2, 2, 1, "قَوْله {فانفجرت} تتمة"],
      [4, 7, 2, "قَوْله {فانبجست}"],
    ]);
    assert.deepEqual(skipped, [3]);
  });

  test("each quote is in the surah the text names before it", () => {
    const text = "قَوْله {فانفجرت} وَفِي الْأَعْرَاف {فانبجست} وَفِي هَذِه السُّورَة {كلوا} وفيها {وَاشْرَبُوا} وَفِي غَيرهَا {مثله}";
    assert.deepEqual(
      quoteSurahs(text, 2, NAMES).map((q) => [q.text, q.surah]),
      [["فانفجرت", 2], ["فانبجست", 7], ["كلوا", 2], ["وَاشْرَبُوا", 2], ["مثله", null]],
    );
    assert.deepEqual(quoteSurahs("وَفِي آل عمرَان {بِغَيْر حق}", 2, NAMES).map((q) => q.surah), [3]);
  });
});
