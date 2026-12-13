// Quran Foundation Content Sync client: keeps a local copy of each tafsir in data/qf-sync/.
// The Quran Foundation terms allow storing their content only through Content Sync, refreshed at
// least every 7 days, so every build runs this first (see package.json "prebuild").
// Docs: https://api-docs.quran.foundation/docs/tutorials/content-sync/getting-started/
//
// Usage: node --env-file-if-exists=.env.local pipeline/qf-sync.ts [--list]
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { QF_SYNC_DIR, TAFSIRS } from "./common.ts";

// ---------- configuration ----------

export interface QfConfig {
  clientId: string;
  clientSecret: string;
  env: string; // "production" | "prelive" (keeps tokens, cursors and copies separate)
  apiBase: string; // .../content/api/v4
  oauthBase: string; // token endpoint origin
  scopes: string[]; // tried in order until the token endpoint accepts one
}

const ENVIRONMENTS: Record<string, { api: string; oauth: string }> = {
  production: { api: "https://apis.quran.foundation/content/api/v4", oauth: "https://oauth2.quran.foundation" },
  prelive: { api: "https://apis-prelive.quran.foundation/content/api/v4", oauth: "https://prelive-oauth2.quran.foundation" },
};

export function configFromEnv(env = process.env): QfConfig {
  const name = env.QF_ENV ?? "production";
  const preset = ENVIRONMENTS[name];
  if (!preset && !(env.QF_API_BASE && env.QF_OAUTH_BASE)) throw new Error(`Unknown QF_ENV "${name}"`);
  if (!env.QF_CLIENT_ID || !env.QF_CLIENT_SECRET) {
    throw new Error(
      "Missing QF_CLIENT_ID / QF_CLIENT_SECRET. Create a project at https://dev-console.quran.foundation/projects " +
        "and put its production credentials in .env.local (see .env.example).",
    );
  }
  return {
    clientId: env.QF_CLIENT_ID,
    clientSecret: env.QF_CLIENT_SECRET,
    env: name,
    apiBase: (env.QF_API_BASE ?? preset.api).replace(/\/$/, ""),
    oauthBase: (env.QF_OAUTH_BASE ?? preset.oauth).replace(/\/$/, ""),
    // New apps get granular scopes; older credentials only accept the umbrella "content" scope.
    scopes: env.QF_SCOPE ? [env.QF_SCOPE] : ["content.sync.read", "content"],
  };
}

// ---------- HTTP ----------

export class QfError extends Error {
  status: number;
  code: string | undefined;
  constructor(status: number, code: string | undefined, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Pulls an error code like "resync_required" out of whatever error shape the API returns. */
function errorCode(body: unknown, text: string): string | undefined {
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    const err = b.error as Record<string, unknown> | string | undefined;
    for (const c of [b.code, typeof err === "object" ? err?.code : err, b.type]) {
      if (typeof c === "string") return c;
    }
  }
  return /\b(resync_required|token_filter_mismatch|snapshot_not_found|rate_limit_exceeded|invalid_scope)\b/.exec(text)?.[1];
}

export class QfClient {
  private token: { value: string; expiresAt: number } | undefined;
  private readonly config: QfConfig;
  constructor(config: QfConfig) {
    this.config = config;
  }

  private async fetchToken(): Promise<string> {
    const basic = Buffer.from(`${this.config.clientId}:${this.config.clientSecret}`).toString("base64");
    let lastError: Error | undefined;
    for (const scope of this.config.scopes) {
      const res = await fetch(`${this.config.oauthBase}/oauth2/token`, {
        method: "POST",
        headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ grant_type: "client_credentials", scope }),
      });
      const text = await res.text();
      if (res.ok) {
        const json = JSON.parse(text) as { access_token: string; expires_in?: number };
        // Refresh a minute early.
        this.token = { value: json.access_token, expiresAt: Date.now() + ((json.expires_in ?? 3600) - 60) * 1000 };
        return json.access_token;
      }
      lastError = new Error(`Token request failed (${res.status}, scope "${scope}"): ${text.slice(0, 300)}`);
      if (!/invalid_scope/.test(text)) break;
    }
    throw lastError;
  }

  private async getToken() {
    if (this.token && Date.now() < this.token.expiresAt) return this.token.value;
    return this.fetchToken();
  }

  /** Resolves "/api/v4/..." paths (as returned in next_page_url / snapshot_url) and API-relative paths. */
  url(pathOrUrl: string) {
    if (/^https?:\/\//.test(pathOrUrl)) return pathOrUrl;
    if (pathOrUrl.startsWith("/api/v4/")) return this.config.apiBase.replace(/\/api\/v4$/, "") + pathOrUrl;
    return this.config.apiBase + pathOrUrl;
  }

  /** GET JSON with auth headers; refreshes the token once on 401, backs off on 429/5xx. */
  async get<T>(pathOrUrl: string): Promise<T> {
    const url = this.url(pathOrUrl);
    let refreshed = false;
    for (let attempt = 1; ; attempt++) {
      const res = await fetch(url, {
        headers: { "x-auth-token": await this.getToken(), "x-client-id": this.config.clientId, Accept: "application/json" },
      });
      const text = await res.text();
      if (res.ok) return JSON.parse(text) as T;

      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        body = undefined;
      }
      const code = errorCode(body, text);
      if (res.status === 401 && !refreshed) {
        refreshed = true;
        this.token = undefined;
        continue;
      }
      if ((res.status === 429 || res.status >= 500) && attempt < 6) {
        const retryAfter = Number(res.headers.get("retry-after"));
        const backoff = retryAfter > 0 ? retryAfter * 1000 : Math.min(30_000, 500 * 2 ** attempt);
        await sleep(backoff * (0.75 + Math.random() * 0.5)); // jitter
        continue;
      }
      throw new QfError(res.status, code, `GET ${url} → ${res.status}${code ? ` (${code})` : ""}: ${text.slice(0, 300)}`);
    }
  }
}

// ---------- local copy ----------

/** A tafsir row as Content Sync returns it (only the fields we rely on are typed). */
export interface TafsirRow {
  id: number;
  resource_id?: number;
  verse_key?: string;
  group_verse_key_from?: string;
  group_verse_key_to?: string;
  start_verse_id: number;
  end_verse_id: number;
  text: string | null;
  [k: string]: unknown;
}

export interface SyncState {
  env: string;
  resourceGroup: "tafsirs";
  resourceId: number;
  filter: string;
  syncToken: string | null;
  lastSyncAt: string | null; // ISO time of the last successful sync
  deleted: boolean;
  /** Content Sync record_key → row id, for keys that differ from the row id. */
  keyAliases: Record<string, string>;
}

export interface Mutation {
  sequence: number;
  type: string;
  resource_group: string;
  resource_id: number;
  record_type?: string | null;
  record_key?: string | null;
  source_record_id?: number | string | null;
  data?: TafsirRow | null;
  snapshot_url?: string | null;
  unavailable_reason?: string | null;
}

interface SyncPage {
  sync: {
    sync_until_sequence?: number;
    has_more: boolean;
    next_page_url: string | null;
    next_sync_token: string | null;
    mutations: Mutation[];
  };
}

interface Snapshot {
  resource_group: string;
  resource_id: number;
  sync_sequence?: number;
  records: TafsirRow[];
}

export const resourceDir = (env: string, id: number) => join(QF_SYNC_DIR, env, `tafsirs-${id}`);

async function readJson<T>(path: string): Promise<T | undefined> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw e;
  }
}

async function writeJsonAtomic(path: string, value: unknown) {
  await writeFile(`${path}.tmp`, JSON.stringify(value), "utf8");
  await rename(`${path}.tmp`, path);
}

export async function loadCopy(env: string, id: number) {
  const dir = resourceDir(env, id);
  const state = await readJson<SyncState>(join(dir, "state.json"));
  const rows = (await readJson<Record<string, TafsirRow>>(join(dir, "rows.json"))) ?? {};
  return { state, rows };
}

// ---------- sync ----------

export interface SyncResult {
  resourceId: number;
  mode: "bootstrap" | "incremental";
  mutations: number;
  rows: number;
  warnings: string[];
}

/**
 * Brings the local copy of one tafsir up to date. Rows and the new sync token are written only
 * after the whole sync succeeds, so a failure part-way leaves the previous copy intact.
 */
export async function syncTafsir(client: QfClient, env: string, id: number): Promise<SyncResult> {
  const filter = `tafsirs:${id}`;
  const dir = resourceDir(env, id);
  await mkdir(dir, { recursive: true });
  const loaded = await loadCopy(env, id);
  const usable = loaded.state && loaded.state.filter === filter && loaded.state.syncToken;

  try {
    return await runSync(client, env, id, filter, usable ? loaded.state! : undefined, usable ? loaded.rows : {});
  } catch (e) {
    // The server can ask us to start over; do so once.
    if (usable && e instanceof QfError && (e.code === "resync_required" || e.code === "token_filter_mismatch")) {
      return runSync(client, env, id, filter, undefined, {});
    }
    throw e;
  }
}

async function runSync(
  client: QfClient,
  env: string,
  id: number,
  filter: string,
  prev: SyncState | undefined,
  prevRows: Record<string, TafsirRow>,
): Promise<SyncResult> {
  const rows = { ...prevRows };
  const state: SyncState = prev
    ? { ...prev, keyAliases: { ...prev.keyAliases } }
    : { env, resourceGroup: "tafsirs", resourceId: id, filter, syncToken: null, lastSyncAt: null, deleted: false, keyAliases: {} };
  const warnings: string[] = [];
  const resources = encodeURIComponent(filter);
  let url: string | null = prev?.syncToken
    ? `/resources/sync?sync_token=${encodeURIComponent(prev.syncToken)}&resources=${resources}&per_page=100`
    : `/resources/sync?bootstrap=true&resources=${resources}&per_page=100`;
  let mutationCount = 0;
  let nextToken: string | null = null;

  while (url) {
    const page: SyncPage = await client.get<SyncPage>(url);
    const mutations = [...page.sync.mutations].sort((a, b) => a.sequence - b.sequence);
    for (const m of mutations) {
      if (m.resource_group !== "tafsirs" || Number(m.resource_id) !== id) continue;
      mutationCount++;
      await applyMutation(client, m, rows, state, warnings);
    }
    if (page.sync.has_more) {
      if (!page.sync.next_page_url) throw new Error("has_more without next_page_url");
      url = page.sync.next_page_url;
    } else {
      nextToken = page.sync.next_sync_token; // only the final page carries it
      url = null;
    }
  }
  if (!nextToken) throw new Error(`Sync of ${filter} finished without a next_sync_token`);

  state.syncToken = nextToken;
  state.lastSyncAt = new Date().toISOString();
  const dir = resourceDir(env, id);
  await writeJsonAtomic(join(dir, "rows.json"), rows);
  await writeJsonAtomic(join(dir, "state.json"), state);
  return { resourceId: id, mode: prev ? "incremental" : "bootstrap", mutations: mutationCount, rows: Object.keys(rows).length, warnings };
}

async function applyMutation(
  client: QfClient,
  m: Mutation,
  rows: Record<string, TafsirRow>,
  state: SyncState,
  warnings: string[],
) {
  switch (m.type) {
    case "RESOURCE_CREATE":
    case "RESOURCE_INVALIDATE": {
      if (!m.snapshot_url) throw new Error(`${m.type} without snapshot_url (sequence ${m.sequence})`);
      const snap = await client.get<Snapshot>(m.snapshot_url);
      for (const k of Object.keys(rows)) delete rows[k];
      state.keyAliases = {};
      for (const r of snap.records) rows[String(r.id)] = r;
      state.deleted = false;
      return;
    }
    case "RESOURCE_DELETE":
      for (const k of Object.keys(rows)) delete rows[k];
      state.keyAliases = {};
      state.deleted = true;
      warnings.push(`resource deleted upstream${m.unavailable_reason ? `: ${m.unavailable_reason}` : ""}`);
      return;
    case "RESOURCE_UPDATE":
      return; // freshness marker only
    case "ROW_CREATE":
    case "ROW_UPDATE": {
      if (!m.data) throw new Error(`${m.type} without data (sequence ${m.sequence})`);
      // Rows are keyed by row id (as in snapshots). Remember record_key when it differs, for deletes.
      const key = String(m.data.id ?? m.record_key);
      if (m.record_key != null && String(m.record_key) !== key) {
        if (!Object.keys(state.keyAliases).length) {
          warnings.push(`record_key "${m.record_key}" differs from row id ${key}; tracking aliases`);
        }
        state.keyAliases[String(m.record_key)] = key;
      }
      rows[key] = m.data; // complete row: replace, don't merge
      return;
    }
    case "ROW_DELETE": {
      const candidates = [m.record_key, m.source_record_id].filter((k) => k != null).map(String);
      let removed = false;
      for (const k of candidates) {
        const key = state.keyAliases[k] ?? k;
        if (rows[key]) {
          delete rows[key];
          delete state.keyAliases[k];
          removed = true;
        }
      }
      if (!removed) warnings.push(`ROW_DELETE for unknown record ${candidates.join("/") || "?"} (sequence ${m.sequence})`);
      return;
    }
    default:
      warnings.push(`ignored unknown mutation type ${m.type}`);
  }
}

// ---------- CLI ----------

async function listArabicTafsirs(client: QfClient) {
  const res = await client.get<{ tafsirs: { id: number; slug: string; name: string; language_name: string }[] }>(
    "/resources/tafsirs?language=ar",
  );
  for (const t of res.tafsirs.filter((t) => t.language_name === "arabic")) console.log(t.id, t.slug, t.name);
}

if (import.meta.main) {
  try {
    const config = configFromEnv();
    const client = new QfClient(config);
    if (process.argv.includes("--list")) {
      await listArabicTafsirs(client);
    } else {
      for (const t of TAFSIRS) {
        const r = await syncTafsir(client, config.env, t.qfResourceId);
        console.log(`qf-sync ${t.slug} (tafsirs:${t.qfResourceId}): ${r.mode}, ${r.mutations} mutations, ${r.rows} rows`);
        for (const w of r.warnings) console.warn(`  warning: ${w}`);
      }
    }
  } catch (e) {
    console.error(`qf-sync failed: ${(e as Error).message}`);
    process.exit(1);
  }
}
