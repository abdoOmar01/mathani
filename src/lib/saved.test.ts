import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { KHATMA_KEY, newKhatma, parseKhatma, readTo } from "./khatma.ts";
import { BOOKMARKS_KEY, NOTES_KEY, exportSaved, forget, importSaved, mergeSaved, parseBookmarks, parseNotes, savedAnchor, tafsirHrefOf } from "./saved.ts";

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
  assert.equal(tafsirHrefOf("2:255"), "/ayah/?s=2&a=255#tafsir");
  assert.equal(tafsirHrefOf("p50"), undefined);
});

/** localStorage, and the window its changes are told to. */
function device() {
  const store = new Map<string, string>();
  const globals = globalThis as { localStorage?: unknown; window?: unknown };
  Object.defineProperty(globals, "localStorage", {
    configurable: true,
    value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
  });
  globals.window = new EventTarget();
  return store;
}

test("the backup: an old file without a khatma, and the later of two khatmas", () => {
  const D = "2026-03-01";
  const old = { app: "quran-sciences", version: 1, bookmarks: [b("2:255", 1)], notes: {} };
  let store = device();
  assert.deepEqual(importSaved(JSON.stringify(old)), { bookmarks: 1, notes: 0, khatma: false });
  assert.equal(store.has(KHATMA_KEY), false);

  const mine = { ...readTo(newKhatma(1, { pages: 20 }, D), 40, D), at: 50 };
  store.set(KHATMA_KEY, JSON.stringify(mine));
  const file = JSON.stringify(exportSaved());
  store = device();
  assert.deepEqual(importSaved(file), { bookmarks: 1, notes: 0, khatma: true });
  assert.deepEqual(parseKhatma(store.get(KHATMA_KEY)!), mine);
  store.set(KHATMA_KEY, JSON.stringify({ ...mine, read: 60, at: 51 }));
  importSaved(file);
  assert.equal(parseKhatma(store.get(KHATMA_KEY)!)!.read, 60);
});

test("forget: what it returns puts the bookmark and the note back, beside what was saved since", () => {
  const store = device();
  const note = { ...b("2:255", 3), text: "ن" };
  store.set(BOOKMARKS_KEY, JSON.stringify([b("p3", 20), b("2:255", 10)]));
  store.set(NOTES_KEY, JSON.stringify({ "2:255": note }));
  const undo = forget("2:255");
  assert.deepEqual(parseBookmarks(store.get(BOOKMARKS_KEY)!).map((x) => x.key), ["p3"]);
  assert.deepEqual(parseNotes(store.get(NOTES_KEY)!), {});
  store.set(BOOKMARKS_KEY, JSON.stringify([b("p9", 30), b("p3", 20)]));
  undo();
  assert.deepEqual(parseBookmarks(store.get(BOOKMARKS_KEY)!).map((x) => x.key), ["p9", "p3", "2:255"]);
  assert.equal(parseNotes(store.get(NOTES_KEY)!)["2:255"].text, "ن");
});

test("savedAnchor: an ayah in the mushaf it was saved in; none for a page", () => {
  assert.deepEqual(savedAnchor("2:255"), { riwaya: "hafs", anchor: "s2a255" });
  assert.deepEqual(savedAnchor("warsh:2:66"), { riwaya: "warsh", anchor: "s2a66" });
  assert.equal(savedAnchor("p50"), null);
  assert.equal(savedAnchor("warsh:p50"), null);
});
