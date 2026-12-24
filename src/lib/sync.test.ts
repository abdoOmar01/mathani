import { beforeEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import { KHATMA_KEY, newKhatma } from "./khatma.ts";
import { LAST_READ_KEY, parseLastRead, saveLastRead } from "./prefs.ts";
import { BOOKMARKS_KEY, parseBookmarks } from "./saved.ts";
import { FORMAT, fileOf, parseFile, type Entries } from "./sync-merge.ts";
import { STATE_KEY, leave, noteNow, removeCopy, syncNow } from "./sync.ts";
import { SYNC_KEY, parseStatus, readStatus, writeStatus } from "./sync-status.ts";

const b = (key: string, at: number) => ({ key, href: `/page/1#${key}`, label: key, at });

// ---------- a browser's storage, and Google ----------

let store: Map<string, string>;
let full: string | null; // a key there is no room for
let files: Map<string, string>;
let calls: string[];
let signedIn: boolean;
let badTokens: number; // how many times Drive refuses the token
let onWrite: () => void;

Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (k === full) throw new Error("QuotaExceededError");
      store.set(k, v);
    },
  },
});
(globalThis as { window?: unknown }).window = new EventTarget();

const md5 = (text: string) => `md5:${text}`;
mock.method(globalThis, "fetch", async (input: string, init: RequestInit = {}) => {
  const url = new URL(input, "https://mathani.example");
  const method = init.method ?? "GET";
  if (url.pathname === "/api/google/") {
    const what = url.searchParams.get("do")!;
    calls.push(what);
    if (what === "token") return signedIn ? Response.json({ token: "t", seconds: 0 }) : Response.json({}, { status: 401 });
    if (what === "revoke") signedIn = false;
    return Response.json({});
  }
  if (badTokens-- > 0) return new Response(null, { status: 401 });
  const id = /\/files\/(.+)$/.exec(url.pathname)?.[1];
  calls.push(id ? `${method} ${id}` : method === "GET" ? "list" : "create");
  const about = (f: string) => ({ id: f, md5Checksum: md5(files.get(f)!) });
  if (!id && method === "GET") return Response.json({ files: [...files.keys()].map(about) });
  if (id && !files.has(id)) return new Response(null, { status: 404 });
  if (method === "GET") return new Response(files.get(id!));
  if (method === "DELETE") return files.delete(id!), new Response(null, { status: 204 });
  const made = id ?? `new${files.size}`;
  const body = String(init.body);
  files.set(made, id ? body : body.split("\r\n\r\n")[2].split("\r\n--")[0]);
  onWrite();
  return Response.json(about(made));
});

beforeEach(() => {
  store = new Map();
  files = new Map();
  calls = [];
  full = null;
  signedIn = true;
  badTokens = 0;
  onWrite = () => {};
  writeStatus({ at: 0 });
});

const keys = () => parseBookmarks(store.get(BOOKMARKS_KEY) ?? null).map((x) => x.key);
const save = (...list: ReturnType<typeof b>[]) => store.set(BOOKMARKS_KEY, JSON.stringify(list));
const inDrive = (id = "new0") => parseFile(files.get(id)!) as Entries;
const put = (id: string, entries: Entries) => files.set(id, JSON.stringify(fileOf(entries)));

describe("syncing", () => {
  test("makes the file, then only looks whether it has changed", async () => {
    save(b("p3", 5));
    await syncNow();
    assert.deepEqual(inDrive(), { "b:p3": { t: 5, v: b("p3", 5) } });
    assert.ok(readStatus()!.at > 0 && !readStatus()!.problem);
    calls = [];
    await syncNow();
    assert.deepEqual(calls.filter((c) => c !== "token"), ["list"]);
  });
  test("takes in what another device changed and removed, and has nothing to send back", async () => {
    save(b("p3", 5), b("p4", 4));
    await syncNow();
    const k = { ...newKhatma(1, { pages: 20 }, "2026-12-23"), at: 9 };
    put("new0", { ...inDrive(), "b:p3": { t: Date.now() + 5, v: null }, k: { t: 9, v: k } });
    calls = [];
    await syncNow();
    assert.deepEqual(keys(), ["p4"]);
    assert.deepEqual(JSON.parse(store.get(KHATMA_KEY)!), k);
    assert.ok(!calls.some((c) => c.startsWith("PATCH")));
  });
  test("the place last read goes both ways, and opening the same place again is not reading on", async () => {
    saveLastRead("/page/20", "20");
    await syncNow();
    assert.equal((inDrive().r.v as { href: string }).href, "/page/20");
    put("new0", { ...inDrive(), r: { t: Date.now() + 5, v: { href: "/page/300", label: "300", at: Date.now() + 5 } } });
    saveLastRead("/page/20", "20");
    await syncNow();
    assert.equal(parseLastRead(store.get(LAST_READ_KEY)!)!.href, "/page/300");
  });
  test("a change made offline counts from when it was made, not from when it is sent", async () => {
    save(b("p3", 5));
    await syncNow();
    save();
    await noteNow();
    const t = (JSON.parse(store.get(STATE_KEY)!) as { entries: Entries }).entries["b:p3"].t;
    await new Promise((r) => setTimeout(r, 5));
    await syncNow();
    assert.deepEqual(inDrive()["b:p3"], { t, v: null });
  });
  test("a change made while it is being sent goes the next time", async () => {
    save(b("p3", 5));
    onWrite = () => save(b("p4", 6), b("p3", 5));
    await syncNow();
    onWrite = () => {};
    await syncNow();
    assert.ok(inDrive()["b:p4"].v);
    assert.deepEqual(keys(), ["p4", "p3"]);
  });
  test("two files, made at once by two devices, become the first", async () => {
    put("one", { "b:p3": { t: 1, v: b("p3", 1) } });
    put("two", { "b:p4": { t: 2, v: b("p4", 2) } });
    await syncNow();
    assert.deepEqual([...files.keys()], ["one"]);
    assert.deepEqual(Object.keys(inDrive("one")).sort(), ["b:p3", "b:p4"]);
    assert.deepEqual(keys(), ["p4", "p3"]);
  });
  test("a token Drive refuses is asked for again, once", async () => {
    badTokens = 1;
    await syncNow();
    assert.equal(readStatus()!.problem, undefined);
    badTokens = 9;
    await syncNow();
    assert.equal(readStatus()!.problem, "failed");
  });
});

describe("nothing is lost", () => {
  test("when the file is gone from Drive: it is made again", async () => {
    save(b("p3", 5));
    await syncNow();
    files.clear();
    await syncNow();
    assert.deepEqual(keys(), ["p3"]);
    assert.ok(inDrive()["b:p3"].v);
  });
  test("when the file is of a later version, or not one: it is left as it is", async () => {
    save(b("p3", 5));
    for (const [text, problem] of [[JSON.stringify({ ...fileOf({}), version: FORMAT + 1 }), "newer"], ['{"cut', "bad"]]) {
      files = new Map([["one", text]]);
      await syncNow();
      assert.equal(files.get("one"), text);
      assert.equal(readStatus()!.problem, problem);
      assert.deepEqual(keys(), ["p3"]);
    }
  });
  test("when there is no room here for what came: it is not taken for removed", async () => {
    save(b("p3", 5));
    await syncNow();
    put("new0", { ...inDrive(), "b:p4": { t: 9, v: b("p4", 9) } });
    full = BOOKMARKS_KEY;
    await syncNow();
    assert.equal(readStatus()!.problem, "full");
    full = null;
    await syncNow();
    assert.equal(readStatus()!.problem, undefined);
    assert.deepEqual(keys(), ["p4", "p3"]);
    assert.ok(inDrive()["b:p4"].v);
  });
  test("when what this device knew is unreadable: as the first time", async () => {
    save(b("p3", 5));
    await syncNow();
    store.set(STATE_KEY, "{cut");
    save();
    await syncNow();
    assert.deepEqual(keys(), ["p3"]);
  });
  test("when access was taken back: it says so, and all stays", async () => {
    save(b("p3", 5));
    await syncNow();
    const { at } = readStatus()!;
    signedIn = false;
    await syncNow();
    assert.deepEqual(readStatus(), { at, problem: "signed-out" });
    assert.deepEqual(keys(), ["p3"]);
  });
});

describe("stopping", () => {
  test("on this device: what is saved stays, here and in Drive, and is not sent any more", async () => {
    save(b("p3", 5));
    await syncNow();
    await leave();
    assert.equal(readStatus(), null);
    calls = [];
    await syncNow();
    assert.deepEqual(calls, []);
    assert.deepEqual([keys(), files.size], [["p3"], 1]);
  });
  test("everywhere: the file is deleted, then the access is taken back", async () => {
    save(b("p3", 5));
    await syncNow();
    calls = [];
    assert.equal(await removeCopy(), true);
    assert.deepEqual(calls.filter((c) => c !== "token"), ["list", "DELETE new0", "revoke"]);
    assert.deepEqual([keys(), readStatus()], [["p3"], null]);
  });
});

test("parseStatus", () => {
  assert.deepEqual(parseStatus('{"at":5,"problem":"full","x":1}'), { at: 5, problem: "full" });
  assert.deepEqual(parseStatus('{"at":5,"problem":"?"}'), { at: 5 });
  for (const bad of [null, "null", "{", "5", "{}"]) assert.equal(parseStatus(bad), null);
  assert.equal(SYNC_KEY, "sync");
});
