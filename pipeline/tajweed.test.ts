import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { alignTajweed, parseTajweedVerse } from "./tajweed.ts";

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
    const html = `أَهْوَ${T("madda_obligatory", "َآ")}ءَهُ${T("ikhafa_shafawi", "م ب")}َعْدَمَا جَ${T("madda_obligatory", "َآ")}ءَكَ`;
    const marks = alignTajweed("13:37", parseTajweedVerse("13:37", html), ["أَهْوَآءَهُم", "بَعْدَ", "مَا", "جَآءَكَ"]);
    assert.deepEqual(marks, [["madda_muttasil", 0, 0], ["ikhafa_shafawi", 0, 1], ["madda_muttasil", 3, 3]]);
  });
  test("drops the same rule repeated in one word", () => {
    const html = `${T("madda_normal", "ا")}لْ${T("madda_normal", "ا")}`;
    assert.deepEqual(alignTajweed("t", parseTajweedVerse("t", html), ["الا"]), [["madda_normal", 0, 0]]);
  });
});
