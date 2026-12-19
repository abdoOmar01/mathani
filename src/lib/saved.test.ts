import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { mergeSaved, parseBookmarks, parseNotes, tafsirHrefOf } from "./saved.ts";

const b = (key: string, at: number) => ({ key, href: `/page/1#${key}`, label: key, at });

describe("parsing what is stored", () => {
  test("keeps only well-formed bookmarks", () => {
    const raw = JSON.stringify([b("2:255", 1), b("p50", 2), b("warsh:2:66", 3), b("qunbul:p4", 4), b("Warsh:2:1", 5), { key: "x", href: "/", label: "", at: 1 }, { key: "1:1", href: "https://evil", label: "", at: 1 }, null]);
    assert.deepEqual(parseBookmarks(raw).map((x) => x.key), ["2:255", "p50", "warsh:2:66", "qunbul:p4"]);
  });
  test("tolerates broken or foreign values", () => {
    assert.deepEqual(parseBookmarks("{oops"), []);
    assert.deepEqual(parseBookmarks('{"a":1}'), []);
    assert.deepEqual(parseNotes("[1]"), {});
    assert.deepEqual(parseNotes(null), {});
  });
  test("keeps notes that have text and a place", () => {
    const raw = JSON.stringify({ "2:255": { ...b("2:255", 3), text: "آية الكرسي" }, "2:1": { text: 5 } });
    assert.deepEqual(Object.keys(parseNotes(raw)), ["2:255"]);
  });
});

describe("mergeSaved", () => {
  test("joins a bookmark and a note on the same place, most recent first", () => {
    const merged = mergeSaved([b("2:255", 10), b("p3", 20)], { "2:255": { ...b("2:255", 30), text: "ن" }, "1:1": { ...b("1:1", 5), text: "م" } });
    assert.deepEqual(
      merged.map((e) => [e.key, e.bookmarked, e.note ?? null]),
      [["2:255", true, "ن"], ["p3", true, null], ["1:1", false, "م"]],
    );
  });
});

test("tafsir links only for ayahs", () => {
  assert.equal(tafsirHrefOf("2:255"), "/ayah/?s=2&a=255");
  assert.equal(tafsirHrefOf("p50"), undefined);
});
