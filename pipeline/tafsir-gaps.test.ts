import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { KNOWN_TAFSIR_GAPS, TAFSIR_JOINS, joinGaps, type PassageRange } from "./tafsir-gaps.ts";
import { TAFSIRS } from "./common.ts";

const P = (surah: number, from: number, to = from): PassageRange => ({ surah, from, to });

describe("joinGaps", () => {
  test("widens the target's passage to the gap, before or after it", () => {
    const passages = [P(5, 96), P(5, 98), P(30, 15), P(30, 17, 18)];
    const { unused } = joinGaps(passages, { "5:97": "5:96", "30:16": "30:17" });
    assert.deepEqual(passages, [P(5, 96, 97), P(5, 98), P(30, 15), P(30, 16, 18)]);
    assert.deepEqual(unused, []);
  });
  test("joins a run of gaps to one passage, and widens the narrowest passage covering the target", () => {
    const passages = [P(26, 176), P(26, 177), P(26, 176, 177), P(26, 181)];
    joinGaps(passages, { "26:178": "26:177", "26:179": "26:177", "26:180": "26:177" });
    assert.deepEqual(passages, [P(26, 176), P(26, 177, 180), P(26, 176, 177), P(26, 181)]);
  });
  test("leaves a gap upstream has filled and reports its join as unused", () => {
    const passages = [P(5, 96), P(5, 97)];
    assert.deepEqual(joinGaps(passages, { "5:97": "5:96" }).unused, ["5:97"]);
    assert.deepEqual(passages, [P(5, 96), P(5, 97)]);
  });
  test("refuses a join across a covered ayah, to another surah, or to an ayah with no passage", () => {
    assert.throws(() => joinGaps([P(26, 173), P(26, 174)], { "26:175": "26:173" }), /26:174 lies between/);
    assert.throws(() => joinGaps([P(5, 96)], { "6:1": "5:96" }), /another surah/);
    assert.throws(() => joinGaps([P(5, 98)], { "5:97": "5:96" }), /no passage covers 5:96/);
  });
});

describe("the tables", () => {
  const slugs = new Set(TAFSIRS.map((t) => t.slug));
  test("name only tafsirs the app has, and no ayah both joined and known missing", () => {
    for (const slug of [...Object.keys(TAFSIR_JOINS), ...Object.keys(KNOWN_TAFSIR_GAPS)]) assert.ok(slugs.has(slug), slug);
    for (const [slug, gaps] of Object.entries(KNOWN_TAFSIR_GAPS)) {
      for (const k of Object.keys(gaps)) assert.ok(!(k in (TAFSIR_JOINS[slug] ?? {})), `${slug} ${k}`);
    }
  });
  test("every join stays in its surah, within a few ayahs", () => {
    for (const joins of Object.values(TAFSIR_JOINS)) {
      for (const [gap, target] of Object.entries(joins)) {
        const [[s, a], [ts, ta]] = [gap, target].map((k) => k.split(":").map(Number));
        assert.equal(s, ts, gap);
        assert.ok(a !== ta && Math.abs(a - ta) <= 3, gap);
      }
    }
  });
});
