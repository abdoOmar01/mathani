import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { addDays, dayOf, endOf, isFinished, newKhatma, parseKhatma, planOfDays, progressOf, readTo, replan, wirdOf, type Khatma } from "./khatma.ts";

const D = "2026-02-26"; // three days before the month's end
const day = (n: number) => addDays(D, n);

/** Reads each day's wird, but on the days missed; returns the pages read each day. */
function follow(k: Khatma, missed: number[] = [], most = 700) {
  const out: number[] = [];
  for (let d = 0; !isFinished(k) && d < most; d++) {
    const w = wirdOf(k, day(d))!;
    if (missed.includes(d)) out.push(0);
    else {
      out.push(w.to - w.from + 1);
      k = readTo(k, w.to, day(d));
    }
  }
  return out;
}

test("days: across a month and a year, and the reader's own calendar day", () => {
  assert.equal(day(3), "2026-03-01");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(dayOf(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
});

describe("the wird", () => {
  test("finishes on the last day, in parts all but equal", () => {
    for (const days of [1, 7, 10, 15, 30, 60, 604]) {
      const pages = follow(newKhatma(1, planOfDays(days, D), D));
      assert.equal(pages.length, days);
      assert.equal(pages.reduce((a, b) => a + b), 604);
      assert.ok(Math.max(...pages) - Math.min(...pages) <= 1, `${days}: ${pages}`);
    }
  });
  test("a day missed is spread over the days left", () => {
    const pages = follow(newKhatma(1, planOfDays(30, D), D), [3, 4]);
    assert.equal(pages.length, 30);
    assert.deepEqual(pages.slice(0, 6), [21, 21, 21, 0, 0, 22]);
  });
  test("of so many pages, a day missed puts the end off", () => {
    const k = newKhatma(1, { pages: 20 }, D);
    assert.equal(endOf(k, D), day(30));
    assert.equal(follow(k).length, 31);
    assert.equal(follow(k, [0]).length, 32);
    assert.equal(follow(k).at(-1), 4);
  });
  test("stays the same through its day, and is the next one tomorrow", () => {
    let k = newKhatma(1, planOfDays(30, D), D);
    assert.deepEqual(wirdOf(k, D), { from: 1, to: 21, done: false });
    k = readTo(k, 10, D);
    assert.deepEqual(wirdOf(k, D), { from: 1, to: 21, done: false });
    k = readTo(k, 25, D); // more than it
    assert.deepEqual(wirdOf(k, D), { from: 1, to: 21, done: true });
    assert.deepEqual(wirdOf(k, day(1)), { from: 26, to: 45, done: false });
  });
  test("past the last day, all that is left; and none once it is finished", () => {
    const k = readTo(newKhatma(1, planOfDays(7, D), D), 500, D);
    assert.deepEqual(wirdOf(k, day(20)), { from: 501, to: 604, done: false });
    assert.equal(endOf(k, day(20)), day(20));
    const all = readTo(k, 604, day(20));
    assert.ok(isFinished(all) && wirdOf(all, day(20))!.done);
    assert.equal(wirdOf(all, day(21)), null);
  });
  test("from a page on, and put right", () => {
    let k = newKhatma(300, { pages: 5 }, D);
    assert.deepEqual(wirdOf(k, D), { from: 300, to: 304, done: false });
    assert.equal(progressOf(k), 0);
    k = readTo(readTo(k, 304, D), 302, D);
    assert.equal(k.read, 302);
    assert.equal(wirdOf(k, D)!.done, false);
    assert.equal(readTo(k, 1, D).read, 299);
    assert.equal(progressOf(readTo(k, 604, D)), 1);
  });
  test("another plan starts from what has been read", () => {
    const k = replan(readTo(newKhatma(1, { pages: 20 }, D), 20, D), { pages: 4 }, D);
    assert.deepEqual(wirdOf(k, D), { from: 21, to: 24, done: false });
  });
});

test("parseKhatma: what was saved, and nothing that is not one", () => {
  const k = readTo(newKhatma(1, planOfDays(30, D), D), 10, D);
  assert.deepEqual(parseKhatma(JSON.stringify(k)), k);
  assert.deepEqual(parseKhatma(JSON.stringify({ ...k, plan: { pages: 3 } }))!.plan, { pages: 3 });
  for (const bad of [null, "null", "{", "[]", "5", JSON.stringify({ ...k, read: 700 }), JSON.stringify({ ...k, plan: { end: "soon" } }), JSON.stringify({ ...k, plan: { pages: 0 } }), JSON.stringify({ ...k, before: 11 })]) {
    assert.equal(parseKhatma(bad), null, String(bad));
  }
});
