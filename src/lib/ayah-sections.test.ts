import { describe, test } from "node:test";
import assert from "node:assert/strict";
import type { AyahData, DataMeta } from "./ayah-data.ts";
import { FOLDED_AT_FIRST, SECTIONS, parseFolded, sectionsOf } from "./ayah-sections.ts";

const book = { title: "", author: "", url: "" };
const meta = {
  nuzulBooks: { asbab: book, naskh: book }, qiraat: { book, readers: [] }, riwayat: [], mutashabihBook: book, waqfBook: book,
} as unknown as DataMeta;
const ayah = (more: Partial<AyahData> = {}) => ({ gharib: [], waqf: [], tajweed: [], ...more }) as unknown as AyahData;
const full = ayah({ gharib: [["", "", 0, 0]], nuzul: [1, 1], mutashabih: [0, 1], stops: 2 });

describe("the sections of an ayah", () => {
  test("all of them, the tafsir first", () => {
    const { shown, absent } = sectionsOf(full, meta, false);
    assert.deepEqual(shown, SECTIONS.map((s) => s.id));
    assert.equal(shown[0], "tafsir");
    assert.deepEqual(absent, []);
  });
  test("what an ayah has nothing of is named, and has no section", () => {
    const { shown, absent } = sectionsOf(ayah(), meta, false);
    assert.deepEqual(shown, ["tafsir", "waqf", "qiraat", "tajweed", "info"]);
    assert.equal(absent.length, 4);
  });
  test("asbab and naskh are told apart", () => {
    const { shown, absent } = sectionsOf(ayah({ nuzul: [0, 2] }), meta, false);
    assert.ok(shown.includes("naskh") && !shown.includes("asbab"));
    assert.ok(absent.includes("سبب نزول") && !absent.includes("دعوى نسخ"));
  });
});

describe("a saved copy from an older version", () => {
  test("a surah's file from before the waqf book: the section is left out, and nothing is said to be absent", () => {
    const { shown, absent } = sectionsOf(ayah(), meta, true);
    assert.ok(!shown.includes("waqf"));
    assert.deepEqual(absent, []);
  });
  test("what it does have is shown", () => assert.deepEqual(sectionsOf(full, meta, true).shown, SECTIONS.map((s) => s.id)));
  test("a meta file that names no books, and an ayah from before all of them", () => {
    assert.deepEqual(sectionsOf({ waqf: [], tajweed: [] } as unknown as AyahData, {} as DataMeta, true).shown, ["tafsir", "tajweed", "info"]);
    assert.deepEqual(sectionsOf(full, {} as DataMeta, true).shown, ["tafsir", "gharib", "tajweed", "info"]);
  });
});

test("folded sections: the reader's choice, even of none, or those folded at first", () => {
  assert.deepEqual(parseFolded('["tafsir",3]'), ["tafsir"]);
  assert.deepEqual(parseFolded("[]"), []);
  for (const raw of [null, "", "null", "{", "{}"]) assert.deepEqual(parseFolded(raw), FOLDED_AT_FIRST);
});
