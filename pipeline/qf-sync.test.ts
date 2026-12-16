// Tests for the Content Sync client against a mock of the documented API, and for the database
// build's use of synced rows. Run: npm test
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { AddressInfo } from "node:net";

const ROOT = join(fileURLToPath(import.meta.url), "..", "..");
const dataDir = mkdtempSync(join(tmpdir(), "quran-qf-test-"));
process.env.QURAN_DATA_DIR = dataDir; // must be set before importing the pipeline modules
const { QfClient, syncTafsir, loadCopy } = await import("./qf-sync.ts");

// ---------- mock Quran Foundation ----------

interface Row {
  id: number;
  start_verse_id: number;
  end_verse_id: number;
  group_verse_key_from?: string;
  group_verse_key_to?: string;
  text: string;
}
const ID = 16;
const mock = {
  snapshot: [] as Row[],
  pages: new Map<string, { mutations: unknown[]; has_more: boolean; next_page_url: string | null; next_sync_token: string | null }>(),
  acceptedScope: "content.sync.read",
  failNextWith401: false,
  failNextWith429: false,
  resyncRequired: false,
  failPage: null as string | null,
  tokensIssued: 0,
  requests: [] as string[],
};

const send = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(JSON.stringify(body));
};

function handle(req: IncomingMessage, res: ServerResponse, body: string) {
  const url = new URL(req.url!, "http://x");
  mock.requests.push(`${req.method} ${url.pathname}${url.search}`);
  if (url.pathname === "/oauth2/token") {
    assert.equal(req.headers.authorization, `Basic ${Buffer.from("cid:secret").toString("base64")}`);
    const params = new URLSearchParams(body);
    assert.equal(params.get("grant_type"), "client_credentials");
    if (params.get("scope") !== mock.acceptedScope) return send(res, 400, { error: "invalid_scope" });
    mock.tokensIssued++;
    return send(res, 200, { access_token: `tok${mock.tokensIssued}`, expires_in: 3600, token_type: "bearer" });
  }
  assert.equal(req.headers["x-client-id"], "cid");
  assert.match(String(req.headers["x-auth-token"]), /^tok\d+$/);
  if (mock.failNextWith401) {
    mock.failNextWith401 = false;
    return send(res, 401, { error: "invalid_token" });
  }
  if (mock.failNextWith429) {
    mock.failNextWith429 = false;
    return send(res, 429, { error: { code: "rate_limit_exceeded" } }, { "retry-after": "0" });
  }
  if (url.pathname === `/content/api/v4/resources/snapshots/tafsirs/${ID}`) {
    return send(res, 200, { resource_group: "tafsirs", resource_id: ID, sync_sequence: 10, records: mock.snapshot });
  }
  if (url.pathname === "/content/api/v4/resources/sync") {
    assert.equal(url.searchParams.get("resources"), `tafsirs:${ID}`);
    assert.equal(url.searchParams.get("per_page"), "100");
    const token = url.searchParams.get("sync_token");
    if (token && mock.resyncRequired) {
      mock.resyncRequired = false;
      return send(res, 410, { error: { code: "resync_required", message: "start over" } });
    }
    const key = url.searchParams.get("bootstrap") === "true" ? `bootstrap${url.searchParams.get("page") ?? ""}` : `${token}${url.searchParams.get("page") ?? ""}`;
    if (mock.failPage === key) return send(res, 400, { error: { code: "bad_request" } });
    const page = mock.pages.get(key);
    if (!page) return send(res, 404, { error: { code: "not_found", key } });
    return send(res, 200, { sync: { sync_until_sequence: 99, ...page } });
  }
  send(res, 404, { error: "unknown path" });
}

const server = createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    try {
      handle(req, res, body);
    } catch (e) {
      send(res, 500, { error: String(e) });
    }
  });
});
let client: InstanceType<typeof QfClient>;
let config: ConstructorParameters<typeof QfClient>[0];

before(async () => {
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  config = {
    clientId: "cid",
    clientSecret: "secret",
    env: "test",
    apiBase: `${base}/content/api/v4`,
    oauthBase: base,
    scopes: ["content.sync.read", "content"],
  };
  client = new QfClient(config);
});
after(() => {
  server.close();
  rmSync(dataDir, { recursive: true, force: true });
});

const row = (id: number, from: number, to: number, text: string): Row => ({ id, start_verse_id: from, end_verse_id: to, text });
const mutation = (sequence: number, type: string, extra: Record<string, unknown> = {}) => ({
  sequence, type, resource_group: "tafsirs", resource_id: ID, resource_content_id: ID, record_type: "tafsir", changed_at: "2026-12-01T00:00:00Z", ...extra,
});

// ---------- Content Sync client ----------

describe("Content Sync client", () => {
  test("bootstrap follows pages, loads the snapshot and keeps only the final page's token", async () => {
    mock.snapshot = [row(1, 1, 1, "a"), row(2, 2, 3, "b"), row(3, 3, 3, "")];
    mock.pages.set("bootstrap", {
      mutations: [mutation(5, "RESOURCE_UPDATE")],
      has_more: true,
      next_page_url: `/api/v4/resources/sync?bootstrap=true&resources=tafsirs%3A${ID}&per_page=100&page=2`,
      next_sync_token: null,
    });
    mock.pages.set("bootstrap2", {
      mutations: [mutation(10, "RESOURCE_CREATE", { snapshot_url: `/api/v4/resources/snapshots/tafsirs/${ID}` })],
      has_more: false,
      next_page_url: null,
      next_sync_token: "T1",
    });
    const r = await syncTafsir(client, "test", ID);
    assert.equal(r.mode, "bootstrap");
    assert.equal(r.rows, 3);
    const { state, rows } = await loadCopy("test", ID);
    assert.equal(state?.syncToken, "T1");
    assert.ok(state?.lastSyncAt);
    assert.deepEqual(Object.keys(rows).sort(), ["1", "2", "3"]);
  });

  test("incremental sync applies row mutations in sequence order and tracks record_key aliases", async () => {
    mock.pages.set("T1", {
      mutations: [
        // Deliberately out of order: the delete (seq 13) must run after the create (seq 12).
        mutation(13, "ROW_DELETE", { record_key: "k-50", data: null }),
        mutation(11, "ROW_UPDATE", { record_key: "1", data: row(1, 1, 1, "a2") }),
        mutation(12, "ROW_CREATE", { record_key: "k-50", data: row(50, 4, 4, "new") }),
        mutation(14, "ROW_DELETE", { record_key: "3", data: null }),
        mutation(15, "ROW_CREATE", { record_key: "60", data: row(60, 5, 6, "kept") }),
        { ...mutation(16, "ROW_CREATE", { data: row(999, 9, 9, "other tafsir") }), resource_id: 14 },
      ],
      has_more: false,
      next_page_url: null,
      next_sync_token: "T2",
    });
    const r = await syncTafsir(client, "test", ID);
    assert.equal(r.mode, "incremental");
    assert.equal(r.mutations, 5); // the mutation for resource 14 is ignored
    assert.ok(r.warnings.some((w) => /record_key "k-50" differs/.test(w)));
    const { state, rows } = await loadCopy("test", ID);
    assert.equal(state?.syncToken, "T2");
    assert.deepEqual(Object.keys(rows).sort(), ["1", "2", "60"]);
    assert.equal(rows["1"].text, "a2");
  });

  test("a failed sync leaves the previous copy and token untouched", async () => {
    const before = await loadCopy("test", ID);
    mock.pages.set("T2", { mutations: [mutation(20, "ROW_DELETE", { record_key: "1" })], has_more: true, next_page_url: "/api/v4/resources/sync?sync_token=T2&resources=tafsirs%3A16&per_page=100&page=2", next_sync_token: null });
    mock.failPage = "T22";
    await assert.rejects(() => syncTafsir(client, "test", ID), /400/);
    mock.failPage = null;
    const afterFail = await loadCopy("test", ID);
    assert.deepEqual(afterFail, before);
    mock.pages.set("T2", { mutations: [], has_more: false, next_page_url: null, next_sync_token: "T2" });
  });

  test("resync_required discards the token and bootstraps again", async () => {
    mock.resyncRequired = true;
    mock.snapshot = [row(1, 1, 2, "fresh")];
    const r = await syncTafsir(client, "test", ID);
    assert.equal(r.mode, "bootstrap");
    const { state, rows } = await loadCopy("test", ID);
    assert.equal(state?.syncToken, "T1");
    assert.deepEqual(Object.keys(rows), ["1"]);
  });

  test("401 refreshes the token once; 429 backs off and retries", async () => {
    const issued = mock.tokensIssued;
    mock.failNextWith401 = true;
    await syncTafsir(client, "test", ID);
    assert.equal(mock.tokensIssued, issued + 1);
    mock.failNextWith429 = true;
    await syncTafsir(client, "test", ID);
  });

  test("falls back to the umbrella 'content' scope for older credentials", async () => {
    mock.acceptedScope = "content";
    const before = mock.tokensIssued;
    await syncTafsir(new QfClient(config), "test", ID);
    assert.equal(mock.tokensIssued, before + 1);
    mock.acceptedScope = "content.sync.read";
  });
});

// ---------- database build from synced rows ----------

describe("build-db with Content Sync copies", () => {
  const runBuild = (extraEnv: Record<string, string> = {}) =>
    execFileSync(process.execPath, [join(ROOT, "pipeline", "build-db.ts")], {
      env: { ...process.env, QURAN_DATA_DIR: dataDir, QF_ENV: "build", ...extraEnv },
      encoding: "utf8",
      stdio: "pipe",
    });

  before(() => {
    const raw = join(ROOT, "data", "raw");
    if (!existsSync(join(raw, "quran-uthmani.txt"))) throw new Error("Run `npm run data:download` first (needs the Tanzil files and mushaf layout)");
    mkdirSync(join(dataDir, "raw"), { recursive: true });
    for (const f of ["quran-data.xml", "quran-uthmani.txt", "quran-simple-clean.txt", "mushaf-layout.json"]) cpSync(join(raw, f), join(dataDir, "raw", f));

    // Synthetic tafsirs covering all 6236 verses: in each surah, verses are grouped in pairs where
    // possible; the second verse of a pair gets an empty-text row, like the real API.
    const meta = readFileSync(join(raw, "quran-data.xml"), "utf8");
    const counts = [...meta.matchAll(/<sura index="(\d+)" ayas="(\d+)"/g)].map((m) => Number(m[2]));
    for (const id of [16, 91, 14]) {
      const rows: Record<string, unknown> = {};
      let vid = 1;
      counts.forEach((n, si) => {
        for (let a = 1; a <= n; a += 2) {
          const end = Math.min(a + 1, n);
          const span = { group_verse_key_from: `${si + 1}:${a}`, group_verse_key_to: `${si + 1}:${end}`, start_verse_id: vid, end_verse_id: vid + end - a };
          rows[`${id}-${vid}`] = { id: vid, ...span, text: `<p onclick="x()">تفسير ${si + 1}:${a}</p><script>bad()</script>` };
          if (end > a) rows[`${id}-${vid + 1}`] = { id: vid + 1, ...span, text: "" };
          vid += end - a + 1;
        }
      });
      const dir = join(dataDir, "qf-sync", "build", `tafsirs-${id}`);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "rows.json"), JSON.stringify(rows));
      writeFileSync(join(dir, "state.json"), JSON.stringify({ env: "build", resourceGroup: "tafsirs", resourceId: id, filter: `tafsirs:${id}`, syncToken: "T", lastSyncAt: new Date().toISOString(), deleted: false, keyAliases: {} }));
    }
  });

  test("builds ranges from synced rows, sanitizes HTML, and passes the data checks", async () => {
    const out = runBuild();
    assert.match(out, /tafsir muyassar: 3\d{3} passages/);
    const checks = execFileSync(process.execPath, [join(ROOT, "pipeline", "checks.ts")], {
      env: { ...process.env, QURAN_DATA_DIR: dataDir },
      encoding: "utf8",
    });
    assert.match(checks, /all checks passed/);
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(join(dataDir, "quran.db"), { readOnly: true });
    const e = db.prepare("SELECT ayah_from, ayah_to, html FROM tafsir_entries WHERE source_id = 'muyassar' AND surah = 2 AND 4 BETWEEN ayah_from AND ayah_to").get() as { ayah_from: number; ayah_to: number; html: string };
    const src = db.prepare("SELECT synced_at, url FROM sources WHERE id = 'muyassar'").get() as { synced_at: string; url: string };
    db.close();
    assert.deepEqual([e.ayah_from, e.ayah_to], [3, 4]);
    assert.equal(e.html, "<p>تفسير 2:3</p>");
    assert.ok(src.synced_at);
    assert.equal(src.url, "https://quran.foundation");
  });

  test("refuses a copy synced more than 7 days ago unless QF_ALLOW_STALE=1", () => {
    const stateFile = join(dataDir, "qf-sync", "build", "tafsirs-91", "state.json");
    const state = JSON.parse(readFileSync(stateFile, "utf8"));
    state.lastSyncAt = new Date(Date.now() - 8 * 86_400_000).toISOString();
    writeFileSync(stateFile, JSON.stringify(state));
    assert.throws(() => runBuild(), (e: { stderr: string }) => /last synced 8\.0 days ago/.test(e.stderr));
    assert.doesNotThrow(() => runBuild({ QF_ALLOW_STALE: "1" }));
    state.lastSyncAt = new Date().toISOString();
    writeFileSync(stateFile, JSON.stringify(state));
  });

  test("refuses to build without a synced copy", () => {
    rmSync(join(dataDir, "qf-sync", "build", "tafsirs-14"), { recursive: true });
    assert.throws(() => runBuild(), (e: { stderr: string }) => /No Content Sync copy of ibn-kathir/.test(e.stderr));
  });
});
