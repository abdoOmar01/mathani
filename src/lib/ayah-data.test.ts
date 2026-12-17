import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { chunkPassages, chunksFor, pickPassage, type Passage } from "./ayah-data.ts";

const p = (from: number, to: number, bytes: number): Passage => [from, to, "x".repeat(bytes)];

describe("chunkPassages", () => {
  test("groups passages in order up to the size, and records the ayahs each chunk covers", () => {
    const { refs, chunks } = chunkPassages([p(1, 2, 40), p(3, 3, 40), p(4, 7, 40), p(8, 8, 10)], 100);
    assert.deepEqual(chunks.map((c) => c.length), [2, 2]);
    assert.deepEqual(refs, [[1, 3, 0], [4, 8, 1]]);
  });
  test("a passage bigger than the size gets a chunk of its own", () => {
    const { refs } = chunkPassages([p(1, 1, 10), p(2, 5, 500), p(6, 6, 10)], 100);
    assert.deepEqual(refs, [[1, 1, 0], [2, 5, 1], [6, 6, 2]]);
  });
  test("measures UTF-8 bytes (Arabic letters are two)", () => {
    const { chunks } = chunkPassages([[1, 1, "ب".repeat(30)], [2, 2, "ب".repeat(30)]], 100);
    assert.equal(chunks.length, 2);
  });
  test("no passages, no chunks", () => assert.deepEqual(chunkPassages([]), { refs: [], chunks: [] }));
});

describe("finding an ayah's passage", () => {
  test("chunksFor lists the chunks whose range holds the ayah", () => {
    assert.deepEqual(chunksFor([[1, 3, 0], [3, 8, 1]], 3), [[1, 3, 0], [3, 8, 1]]);
    assert.deepEqual(chunksFor([[1, 3, 0]], 9), []);
    assert.deepEqual(chunksFor(undefined, 1), []);
  });
  test("pickPassage takes the narrowest passage containing the ayah", () => {
    const ps: Passage[] = [[1, 5, "wide"], [3, 4, "narrow"], [6, 6, "other"]];
    assert.equal(pickPassage(ps, 4)?.[2], "narrow");
    assert.equal(pickPassage(ps, 2)?.[2], "wide");
    assert.equal(pickPassage(ps, 9), undefined);
  });
});
