import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { wordAt } from "../src/lib/reciters.ts";
import { packWords, soundMap, wordStarts, type SoundPoint } from "./recitation-words.ts";

describe("the time in our copy", () => {
  test("goes along the line between the places compared, and keeps the shift beyond them", () => {
    const ours = soundMap([[10_000, 15_000, 1], [110_000, 114_000, 0.95]]);
    assert.equal(ours(10_000), 15_000);
    assert.equal(ours(60_000), 64_500);
    assert.equal(ours(5_000), 10_000);
    assert.equal(ours(120_000), 124_000);
  });
  test("leaves out a place whose sound is not the same", () => {
    assert.equal(soundMap([[0, 1000, 1], [50_000, 99_000, 0.4], [100_000, 101_000, 1]])(50_000), 51_000);
  });
  test("jumps halfway where a cut is placed closely, and does not know the times around one that is not", () => {
    const near: SoundPoint[] = [[0, 1000, 1], [4000, 9000, 1]];
    assert.equal(soundMap(near)(1000), 2000);
    assert.equal(soundMap(near)(3000), 8000);
    assert.equal(soundMap([[0, 1000, 1], [40_000, 45_000, 1]])(20_000), null);
  });
});

describe("the words of an ayah", () => {
  const ayah = (segments: number[][], to = 1000) => ({ from: 0, to, segments });
  const words = ["قل", "هو", "الله", "أحد"]; // shares go by their letters, less the long vowels

  test("one after the other, and again when the reciter goes back", () => {
    const starts = wordStarts("112:1", ayah([[1, 0, 100], [2, 100, 200], [3, 200, 300], [2, 300, 400], [3, 400, 500], [4, 500, 900]]), words);
    assert.deepEqual(starts, [[0, 0], [1, 100], [2, 200], [1, 300], [2, 400], [3, 500]]);
    assert.deepEqual(packWords(starts), [0, 100, 200, [1, 300], 400, 500]);
  });
  test("a word without a time shares that of the word before it", () => {
    assert.deepEqual(wordStarts("112:1", ayah([[1, 0, 100], [2, 100, 200], [4, 500, 900]]), words), [[0, 0], [1, 100], [2, 200], [3, 500]]);
    assert.deepEqual(wordStarts("112:1", ayah([[2, 0, 400], [3, 400, 600], [4, 600, 900]]), words).slice(0, 2), [[0, 0], [1, 267]]);
  });
  test("two words Quran.com writes as one, by their length", () => {
    const text = ["فَمَنۢ", "بَدَّلَهُۥ", "بَعْدَ", "مَا", "سَمِعَهُۥ"];
    assert.deepEqual(wordStarts("2:181", ayah([[1, 0, 0], [2, 100, 0], [3, 200, 0], [4, 700, 0]]), text), [[0, 0], [1, 100], [2, 200], [3, 575], [4, 700]]);
  });
  test("none when too many have no time, or it is another ayah's", () => {
    assert.deepEqual(wordStarts("1:1", ayah([[1, 0, 100]]), [...words, ...words]), []);
    assert.deepEqual(wordStarts("112:1", ayah([[1, 5000, 5100], [1]]), words), []);
  });
});

test("wordAt: the word at a time, from the ayah's first to its last", () => {
  const ayah = [100, 200, 300, [1, 400] as [number, number], 500, 600];
  assert.equal(wordAt(ayah, 0), 0);
  assert.equal(wordAt(ayah, 250), 1);
  assert.equal(wordAt(ayah, 450), 1);
  assert.equal(wordAt(ayah, 550), 2);
  assert.equal(wordAt(ayah, 9999), 3);
  assert.equal(wordAt([], 0), null);
  assert.equal(wordAt([6000, 7000], 1000), null); // before the first word
  assert.equal(wordAt([6000, 7000], 5000), 0);
  assert.equal(wordAt(undefined, 0), null);
});
