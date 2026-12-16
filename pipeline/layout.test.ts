// Tests for aligning the mushaf line layout to the Tanzil words. Run: npm test
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { alignAyah, tanzilWords, type ApiWord } from "./layout.ts";

const word = (text: string, line: number, page = 3): ApiWord => ({ char_type_name: "word", text_uthmani: text, v2_page: page, line_v2: line });
const end = (line: number, page = 3): ApiWord => ({ char_type_name: "end", text_uthmani: "٦", v2_page: page, line_v2: line });

describe("alignAyah", () => {
  test("maps words one to one and keeps the end sign's own line", () => {
    // 84:3: the line is full, so the end sign starts the next line.
    const l = alignAyah("84:3", ["وَإِذَا", "ٱلْأَرْضُ", "مُدَّتْ"], [word("وَإِذَا", 5), word("ٱلْأَرْضُ", 5), word("مُدَّتْ", 5), end(6)]);
    assert.deepEqual(l, { p: 3, w: [5, 5, 5], e: 6 });
  });

  test("gives both Tanzil words the line of an API word that joins them", () => {
    const l = alignAyah(
      "2:181",
      ["فَمَنۢ", "بَدَّلَهُۥ", "بَعْدَ", "مَا", "سَمِعَهُۥ"],
      [word("فَمَنۢ", 14), word("بَدَّلَهُۥ", 14), word("بَعْدَ مَا", 14), word("سَمِعَهُۥ", 15), end(15)],
    );
    assert.deepEqual(l.w, [14, 14, 14, 14, 15]);
  });

  test("tolerates different spellings of long vowels and hamza seats", () => {
    const l = alignAyah("11:13", ["أَمْ", "يَقُولُونَ", "ٱفْتَرَىٰهُ"], [word("أَمْ", 1), word("يَقُولُونَ", 1), word("افْتَرَاهُ ۖ", 2), end(2)]);
    assert.deepEqual(l.w, [1, 1, 2]);
  });

  test("refuses words that don't match, and ayahs split over two pages", () => {
    assert.throws(() => alignAyah("1:1", ["قُلْ", "هُوَ"], [word("قُلْ هُوَ ٱللَّهُ", 1), end(1)]), /more words|cannot align/);
    assert.throws(() => alignAyah("1:1", ["قُلْ"], [word("قُلْ", 15, 3), end(1, 4)]), /spans pages/);
  });
});

describe("tanzilWords", () => {
  test("drops pause marks and the opening basmala", () => {
    assert.deepEqual(tanzilWords("بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ الٓمٓ", 2, 1), ["الٓمٓ"]);
    assert.deepEqual(tanzilWords("ذَٰلِكَ ٱلْكِتَـٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًۭى", 2, 2).length, 6);
  });
});
