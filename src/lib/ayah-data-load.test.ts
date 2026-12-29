import { afterEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import { DATA_FORMAT, renewStale, isOld, load, peek, subscribeRenewed, surahFile } from "./ayah-data.ts";

const now = { v: DATA_FORMAT, surah: 1 };
const old = { surah: 1 };
/** Answers each request in turn; the last answer goes on. What was asked for is noted. */
function answers(...list: (unknown | Error | Promise<Response>)[]) {
  const asked: (string | undefined)[] = [];
  mock.method(globalThis, "fetch", (_: string, init?: RequestInit) => {
    const a = list[Math.min(asked.length, list.length - 1)];
    asked.push(init?.cache);
    if (a instanceof Error) return Promise.reject(a);
    return a instanceof Promise ? a : Promise.resolve(Response.json(a));
  });
  return asked;
}
afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
});
// The loader keeps files for the session: each test has a file of its own.
let n = 0;
const file = () => surahFile(++n);

test("which files are old: those that carry a version, and have an earlier one or none", () => {
  assert.equal(isOld(surahFile(1), old), true);
  assert.equal(isOld("/data/meta.json", { v: DATA_FORMAT - 1 }), true);
  assert.equal(isOld(surahFile(1), now), false);
  assert.equal(isOld(surahFile(1), { v: DATA_FORMAT + 1 }), false); // a newer build's, to a page not reloaded yet
  assert.equal(isOld("/data/waqf/1.json", { notes: [] }), false);
});

describe("load", () => {
  test("a file of this version is asked for once", async () => {
    const asked = answers(now);
    const f = file();
    assert.deepEqual(await load(f), { ok: true, data: now });
    await load(f);
    assert.deepEqual(asked, [undefined]);
  });
  test("an old copy is replaced by a new one from the network", async () => {
    const asked = answers(old, now);
    const f = file();
    assert.deepEqual(await load(f), { ok: true, data: now });
    assert.deepEqual(asked, [undefined, "no-cache"]);
    assert.deepEqual(peek(f), now);
  });
  test("with no network it is shown, marked, and asked for again when told to", async () => {
    answers(old, new TypeError("offline"), old, now);
    const f = file();
    assert.deepEqual(await load(f), { ok: true, data: old, stale: true });
    assert.equal(((await load(f)) as { stale?: boolean }).stale, true);
    renewStale();
    assert.deepEqual(await load(f), { ok: true, data: now });
  });
  test("a server still on the old version: its file, marked", async () => {
    answers(old);
    assert.deepEqual(await load(file()), { ok: true, data: old, stale: true });
  });
  test("a new copy that is slow to come is not waited for, and takes its place once it is here", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    let answer: (r: Response) => void = () => {};
    answers(old, new Promise<Response>((resolve) => (answer = resolve)));
    const f = file();
    const first = load(f);
    await new Promise(setImmediate);
    mock.timers.tick(10_000);
    assert.deepEqual(await first, { ok: true, data: old, stale: true });
    let told = 0;
    const unsubscribe = subscribeRenewed(() => told++);
    answer(Response.json(now));
    await new Promise((r) => setImmediate(() => setImmediate(r)));
    unsubscribe();
    assert.equal(told, 1);
    assert.deepEqual(await load(f), { ok: true, data: now });
  });
  test("a failed load is forgotten", async () => {
    answers(new TypeError("offline"), now);
    const f = file();
    assert.equal((await load(f)).ok, false);
    assert.deepEqual(await load(f), { ok: true, data: now });
  });
});
