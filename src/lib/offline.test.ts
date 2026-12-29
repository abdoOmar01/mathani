import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { isBehind, mushafFiles, parseDataUpdates, parseUpdates, pendingOf } from "./offline.ts";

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

describe("data the app has added to", () => {
  const renew = { urls: ["/page/2/", "/page/3/"], since: 100 };
  test("only the files it names are renewed, with whatever is missing", () => {
    assert.deepEqual(pendingOf(urls, stored({ "/page/1/": 1, "/page/2/": 99, "/page/3/": 100 }), 0, renew), ["/page/2/", "/page/4/"]);
  });
  test("beside an unfinished update of all of them, the later start stands", () => {
    const at = stored({ "/page/1/": 60, "/page/2/": 60, "/page/3/": 120, "/page/4/": 40 });
    assert.deepEqual(pendingOf(urls, at, 50, renew), ["/page/2/", "/page/4/"]);
    assert.deepEqual(pendingOf(urls, at, 200, renew), urls);
  });
  test("a download from before there were versions, or from an earlier one, is behind", () => {
    assert.equal(isBehind(1, undefined), true);
    assert.equal(isBehind(2, { format: 1, since: 0 }), true);
    assert.equal(isBehind(1, { format: 1, since: 5 }), false);
  });
  test("what is saved of it: anything unreadable is nothing", () => {
    assert.deepEqual(parseDataUpdates('{"quran":{"format":1,"since":0},"x":3,"y":{"format":1},"z":null}'), { quran: { format: 1, since: 0 } });
    for (const raw of [null, "", "null", "{", "[]", "3"]) assert.deepEqual(parseDataUpdates(raw), {});
  });
});
