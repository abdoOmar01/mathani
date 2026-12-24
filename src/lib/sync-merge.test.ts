import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { newKhatma, readTo } from "./khatma.ts";
import { FORMAT, fileOf, forgetRemoved, merge, noteChanges, parseEntries, parseFile, sameEntries, savedOf, type Entries, type Saved } from "./sync-merge.ts";

const D = "2026-12-23";
const b = (key: string, at: number) => ({ key, href: `/page/1#${key}`, label: key, at });
const n = (key: string, at: number, text: string) => ({ href: `/page/1#${key}`, label: key, at, text });
const none: Saved = { khatma: null, place: null, bookmarks: [], notes: {} };
const khatma = { ...newKhatma(1, { pages: 20 }, D), at: 100 };

/** A device, and the Drive file both share. */
class Device {
  known: Entries | null = null;
  saved: Saved;
  constructor(saved: Saved = none) {
    this.saved = structuredClone(saved);
  }
  /** Reads the file and merges it in; what it would then write. */
  sync(file: Entries, now: number): Entries {
    this.known = merge(noteChanges(this.known, this.saved, now), file);
    this.saved = savedOf(this.known);
    return this.known;
  }
}

describe("two devices", () => {
  test("the first time: what is on either is on both, and of one place's two notes the later", () => {
    const x = new Device({ ...none, khatma, bookmarks: [b("2:255", 5)], notes: { "1:1": n("1:1", 7, "قديمة") } });
    const y = new Device({ ...none, khatma: { ...khatma, read: 40, at: 200 }, bookmarks: [b("p3", 9)], notes: { "1:1": n("1:1", 8, "جديدة") } });
    const file = y.sync(x.sync({}, 1000), 1000);
    x.sync(file, 1001);
    assert.deepEqual(x.saved, y.saved);
    assert.equal(x.saved.khatma!.read, 40);
    assert.deepEqual(x.saved.bookmarks.map((k) => k.key), ["p3", "2:255"]);
    assert.equal(x.saved.notes["1:1"].text, "جديدة");
  });

  test("a wird read on one is read on the other", () => {
    const x = new Device({ ...none, khatma });
    const y = new Device();
    let file = y.sync(x.sync({}, 1000), 1001);
    y.saved.khatma = { ...readTo(y.saved.khatma!, 20, D), at: 2000 };
    file = y.sync(file, 2000);
    x.sync(file, 2001);
    assert.equal(x.saved.khatma!.read, 20);
  });

  test("what is removed on one is removed on the other, and undone there too, though its own time is old", () => {
    const x = new Device({ ...none, khatma, bookmarks: [b("2:255", 5)], notes: { "1:1": n("1:1", 7, "ن") } });
    const y = new Device();
    let file = y.sync(x.sync({}, 1000), 1001);
    x.saved = structuredClone(none);
    file = x.sync(file, 2000);
    y.sync(file, 2001);
    assert.deepEqual(y.saved, none);
    x.saved = { ...none, khatma, bookmarks: [b("2:255", 5)], notes: { "1:1": n("1:1", 7, "ن") } };
    file = x.sync(file, 3000);
    y.sync(file, 3001);
    assert.deepEqual(y.saved, x.saved);
    assert.equal(y.saved.bookmarks.length, 1);
  });

  test("changes made on both while offline: each stands, and of one place's the later", () => {
    const x = new Device({ ...none, bookmarks: [b("2:255", 5), b("p3", 6)] });
    const y = new Device();
    let file = y.sync(x.sync({}, 1000), 1001);
    x.saved.bookmarks = [b("p9", 1500), ...x.saved.bookmarks.filter((k) => k.key !== "p3")];
    x.known = noteChanges(x.known, x.saved, 1500);
    y.saved.notes["2:2"] = n("2:2", 1600, "ن");
    y.known = noteChanges(y.known, y.saved, 1600);
    file = y.sync(x.sync(file, 9000), 9001);
    x.sync(file, 9002);
    assert.deepEqual(x.saved, y.saved);
    assert.deepEqual(x.saved.bookmarks.map((k) => k.key), ["p9", "2:255"]);
    assert.equal(x.saved.notes["2:2"].text, "ن");
  });

  test("a change that the other device wrote over is sent again", () => {
    const x = new Device({ ...none, bookmarks: [b("2:255", 5)] });
    const y = new Device();
    const before = structuredClone(y.sync(x.sync({}, 1000), 1001));
    x.saved.bookmarks = []; // both read `before`, and y writes last
    x.sync(before, 2000);
    y.saved.bookmarks = [b("p3", 2000), ...y.saved.bookmarks];
    const file = x.sync(y.sync(before, 2000), 2001);
    y.sync(file, 2002);
    for (const d of [x, y]) assert.deepEqual(d.saved.bookmarks.map((k) => k.key), ["p3"]);
  });

  test("the place last read is that of the device read on last, whichever connects first", () => {
    const at = (page: number, t: number) => ({ href: `/page/${page}`, label: `${page}`, at: t });
    const x = new Device({ ...none, place: at(300, 900) });
    const y = new Device({ ...none, place: at(20, 500) });
    let file = y.sync(x.sync({}, 1000), 1001);
    assert.equal(y.saved.place!.href, "/page/300");
    y.saved.place = at(301, 2000);
    file = y.sync(file, 2000);
    x.sync(file, 2001);
    assert.equal(x.saved.place!.href, "/page/301");
    x.saved.place = null; // not there: nothing the reader did
    x.sync(file, 3000);
    assert.equal(x.saved.place!.href, "/page/301");
  });

  test("a device that synced before the place was kept gives its own time, not the time it is first sent", () => {
    const x = new Device({ ...none, place: { href: "/page/20", label: "20", at: 0 } });
    x.known = { k: { t: 5, v: null } };
    assert.equal(x.sync({ r: { t: 900, v: { href: "/page/300", label: "300", at: 900 } } }, 5000).r.t, 900);
    assert.equal(x.saved.place!.href, "/page/300");
  });

  test("a change is later than what it changed, though that came from a clock ahead", () => {
    const x = new Device();
    x.sync({ "b:p3": { t: 99_999, v: b("p3", 99_999) } }, 1000);
    x.saved.bookmarks = [];
    assert.deepEqual(x.sync({ "b:p3": { t: 99_999, v: b("p3", 99_999) } }, 1001)["b:p3"], { t: 100_000, v: null });
  });
});

describe("merging", () => {
  const p: Entries = { k: { t: 5, v: khatma }, "b:p3": { t: 5, v: null }, "b:p4": { t: 1, v: b("p4", 1) } };
  const q: Entries = { k: { t: 5, v: { ...khatma, read: 9 } }, "b:p3": { t: 5, v: b("p3", 5) }, "b:p4": { t: 2, v: null } };
  test("gives one answer in either order, and again", () => {
    const m = merge(p, q);
    assert.ok(sameEntries(m, merge(q, p)));
    assert.ok(sameEntries(m, merge(m, p)) && sameEntries(m, merge(m, q)));
    assert.ok(m["b:p3"].v && !m["b:p4"].v);
  });
  test("nothing changed is nothing to send, whatever the order of the fields", () => {
    const known: Entries = { "b:p4": { t: 1, v: { at: 1, label: "p4", href: "/page/1#p4", key: "p4" } } };
    assert.deepEqual(noteChanges(known, { ...none, bookmarks: [b("p4", 1)] }, 50), known);
    assert.ok(sameEntries(known, { "b:p4": { v: b("p4", 1), t: 1 } }));
  });
  test("a removal is forgotten after a year", () => {
    const year = 366 * 86_400_000;
    assert.deepEqual(Object.keys(forgetRemoved(p, year)), ["k", "b:p4"]);
    assert.equal(Object.keys(forgetRemoved(p, 1000)).length, 3);
  });
});

test("reading a file: what was written; nothing malformed; and not one of a later version", () => {
  const entries: Entries = { k: { t: 5, v: khatma }, r: { t: 8, v: { href: "/page/9", label: "٩", at: 8 } }, "b:2:255": { t: 5, v: b("2:255", 5) }, "n:2:255": { t: 6, v: n("2:255", 6, "ن") }, "b:p3": { t: 7, v: null } };
  assert.deepEqual(parseFile(JSON.stringify(fileOf(entries))), entries);
  assert.deepEqual(parseEntries({ k: { t: 1, v: { read: 5 } }, r: { t: 1, v: { href: "https://evil", label: "", at: 1 } }, "b:p3": { t: 1, v: b("p4", 1) }, "b:p5": { t: "x", v: null }, "n:1:1": { t: 1, v: { text: 5 } }, "x:1": { t: 1, v: null }, "b:p6": null, "b:p7": { t: 1 } }), {});
  const evil = { "b:p3": { t: 1, v: { ...b("p3", 1), href: "https://evil" } } };
  assert.deepEqual(parseEntries(evil), {});
  assert.equal(parseFile(JSON.stringify({ ...fileOf(entries), version: FORMAT + 1 })), "newer");
  for (const bad of ["", "{", "null", "[]", "{}", '{"app":"quran-sciences-sync","version":1}']) assert.equal(parseFile(bad), "bad", bad);
});
