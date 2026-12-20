import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { alignChars, alignTajweed, parseTajweedVerse, repairTajweed } from "./tajweed.ts";

const T = (rule: string, s: string) => `<tajweed class=${rule}>${s}</tajweed>`;

describe("parseTajweedVerse", () => {
  test("finds each rule's words, across word boundaries, ignoring the end number and pause marks", () => {
    // «لَا تَأْخُذُهُۥ سِنَةٌ وَلَا نَوْمٌ ۚ لَّهُۥ»
    const html = `لَا تَأْخُذُهُ${T("madda_normal", "ۥ")} سِنَ${T("idgham_ghunnah", "ةٌ و")}َلَا نَوْ${T("idgham_wo_ghunnah", "مٌ ۚ ل")}َّهُ <span class=end>٢٥٥</span>`;
    const { words, spans } = parseTajweedVerse("t", html);
    assert.equal(words.length, 6); // the standalone ۚ is not a word
    assert.deepEqual(
      spans.map((s) => [s.rule, s.from, s.to]),
      [["madda_normal", 1, 1], ["idgham_ghunnah", 2, 3], ["idgham_wo_ghunnah", 4, 5]],
    );
  });
  test("skips a damaged tag and reports it", () => {
    const warnings: string[] = [];
    const { words, spans } = parseTajweedVerse("32:3", `${T("ham_wasl", "ٱ")}فْتَرَ>ٮٰ</tajweed>هُ`, warnings);
    assert.deepEqual(words, ["ٱفْتَرَٮٰهُ"]);
    assert.equal(spans.length, 1);
    assert.equal(warnings.length, 1);
  });
  test("repairs 32:3's damaged tag to the madd of the same words in 10:38 and 11:13", () => {
    const damaged = `أَمْ يَقُولُونَ ${T("ham_wasl", "ٱ")}فْتَرَ>ٮٰ</tajweed>هُ‌ۚ بَلْ`;
    const warnings: string[] = [];
    const { words, spans } = parseTajweedVerse("32:3", repairTajweed("32:3", damaged), warnings);
    assert.ok(words[2].startsWith("ٱفْتَرَٮٰهُ"));
    assert.deepEqual(spans.map((s) => [s.rule, s.from]), [["ham_wasl", 2], ["madda_normal", 2]]);
    assert.deepEqual(warnings, []);
    const fixed: string[] = [];
    const clean = `${T("ham_wasl", "ٱ")}فْتَرَ${T("madda_normal", "ٮٰ")}هُ`;
    assert.equal(repairTajweed("32:3", clean, fixed), clean);
    assert.deepEqual(fixed, ["32:3"]);
  });
  test("splits the API's obligatory madd into muttasil and munfasil", () => {
    // 2:13 «كَمَآ ءَامَنَ … ٱلسُّفَهَآءُ», 2:35 «يَـٰٓـَٔادَمُ» (a hamza mark on a tatweel), 2:181 «يُبَدِّلُونَهُۥٓ ۚ إِنَّ»
    const O = (t: string) => T("madda_obligatory", t);
    const { spans } = parseTajweedVerse(
      "t",
      `كَم${O("َآ")} ءَامَنَ ٱلسُّفَه${O("َا")}ٓءُ يَ${O("ـٰٓـ")}ــَٔادَمُ يُبَدِّلُونَهُ${O("ۥٓ\u200cۚ")} إِنَّ`,
    );
    assert.deepEqual(
      spans.map((s) => [s.rule, s.from]),
      [["madda_munfasil", 0], ["madda_muttasil", 2], ["madda_muttasil", 3], ["madda_munfasil", 4]],
    );
  });
  test("refuses rules it does not know", () => {
    assert.throws(() => parseTajweedVerse("t", T("unknown_rule", "ا")), /unknown tajweed rule/);
  });
});

describe("alignTajweed", () => {
  test("maps rules inside a word the API joins to the right Tanzil word", () => {
    // API: «أَهْوَآءَهُم بَعْدَمَا جَآءَكَ», Tanzil: «أَهْوَآءَهُم بَعْدَ مَا جَآءَكَ»
    const html = `أَهْو${T("madda_obligatory", "َآ")}ءَهُ${T("ikhafa_shafawi", "م ب")}َعْدَمَا ج${T("madda_obligatory", "َآ")}ءَكَ`;
    const marks = alignTajweed("13:37", parseTajweedVerse("13:37", html), ["أَهْوَآءَهُم", "بَعْدَ", "مَا", "جَآءَكَ"]);
    assert.deepEqual(marks, [
      ["madda_muttasil", 0, 0, 5, 6],
      ["ikhafa_shafawi", 0, 1, 11, 0],
      ["madda_muttasil", 3, 3, 1, 2],
    ]);
  });
  test("keeps a rule twice in one word as two places, and drops an exact repeat", () => {
    const html = `${T("madda_normal", "ا")}لْ${T("madda_normal", "ا")}`;
    assert.deepEqual(alignTajweed("t", parseTajweedVerse("t", html), ["الْا"]), [
      ["madda_normal", 0, 0, 0, 0],
      ["madda_normal", 0, 0, 3, 3],
    ]);
  });
  test("places a rule on the Tanzil letters where the two texts write a word differently", () => {
    // API «ذَٲلِكَ» (U+0672), Tanzil «ذَٰلِكَ» (dagger alef); API «كَفَرُواْ», Tanzil «كَفَرُوا۟»;
    // API «مٌ‌ۚ ل» (a pause mark inside the span), Tanzil «نَوْمٌ» «لَّهُۥ».
    const html = `ذ${T("madda_normal", "َٲ")}لِكَ كَفَرُو${T("slnt", "اْ")} نَوْ${T("idgham_wo_ghunnah", "مٌ\u200cۚ ل")}َّهُ`;
    assert.deepEqual(alignTajweed("t", parseTajweedVerse("t", html), ["ذَٰلِكَ", "كَفَرُوا۟", "نَوْمٌ", "لَّهُ"]), [
      ["madda_normal", 0, 0, 1, 2],
      ["slnt", 1, 1, 7, 8],
      ["idgham_wo_ghunnah", 2, 3, 4, 0],
    ]);
  });
});

describe("alignChars", () => {
  test("matches the same places, and characters only one text has to -1", () => {
    assert.deepEqual(alignChars("صِرَٲطَ", "صِرَٰطَ"), [0, 1, 2, 3, 4, 5, 6]);
    assert.deepEqual(alignChars("رَيْبَ\u200cۛ", "رَيْبَ"), [0, 1, 2, 3, 4, 5, -1, -1]);
  });
});
