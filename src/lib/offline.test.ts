import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { parseUpdates, pendingOf } from "./offline.ts";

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
