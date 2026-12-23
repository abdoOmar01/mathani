import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { mushafFiles, parseUpdates, pendingOf } from "./offline.ts";

const urls = ["/page/1/", "/page/2/", "/page/3/", "/page/4/"];
const stored = (at: Record<string, number>) => new Map(Object.entries(at));

describe("what a download has still to fetch", () => {
  test("nothing stored: every file", () => {
    assert.deepEqual(pendingOf(urls, new Map()), urls);
  });
  test("part stored: only the files that are missing, in order", () => {
    assert.deepEqual(pendingOf(urls, stored({ "/page/1/": 0, "/page/3/": 0, "/other/": 0 })), ["/page/2/", "/page/4/"]);
  });
  test("all stored: nothing", () => {
    assert.deepEqual(pendingOf(urls, stored(Object.fromEntries(urls.map((u) => [u, 0])))), []);
  });
});

describe("the mushaf's files", () => {
  test("each page's HTML, and beside it what a turn to it loads", () => {
    const files = mushafFiles(["__next._tree.txt", "x.txt"]);
    assert.equal(files.length, 604 * 3 + 1);
    assert.deepEqual(files.slice(-4), ["/page/604/", "/page/604/__next._tree.txt", "/page/604/x.txt", "/page/1/__next._index.txt"]);
  });
  test("a manifest without payloads: the HTML alone", () => {
    assert.equal(mushafFiles().length, 604);
  });
  test("a download from before the payloads: they alone are missing", () => {
    const had = stored(Object.fromEntries(mushafFiles().map((u) => [u, 0])));
    assert.deepEqual(pendingOf(mushafFiles(["x.txt"]), had).slice(0, 2), ["/page/1/x.txt", "/page/2/x.txt"]);
  });
});

describe("an update", () => {
  test("half done: the copies from before it began, and any that is missing", () => {
    assert.deepEqual(pendingOf(urls, stored({ "/page/1/": 200, "/page/2/": 99, "/page/4/": 100 }), 100), ["/page/2/", "/page/3/"]);
  });
  test("finished: nothing", () => {
    assert.deepEqual(pendingOf(urls, stored(Object.fromEntries(urls.map((u) => [u, 101]))), 100), []);
  });
});

test("saved updates: anything unreadable is no update", () => {
  assert.deepEqual(parseUpdates('{"quran":5,"x":"y"}'), { quran: 5 });
  for (const raw of [null, "", "null", "{", "[]", "3"]) assert.deepEqual(parseUpdates(raw), {});
});
