// The function that signs readers in (api/google.ts). Its test is here, as Vercel would serve one in api/.
import { afterEach, beforeEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { GET, POST } from "../../api/google.ts";

const SITE = "https://mathani.example";
const SCOPE = "https://www.googleapis.com/auth/drive.appdata";
let asked: { url: string; body: URLSearchParams }[] = [];
let google: () => Response | Promise<Response>;

beforeEach(() => {
  Object.assign(process.env, { GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "the-secret", SYNC_COOKIE_SECRET: "x".repeat(32) });
  asked = [];
  google = () => Response.json({ access_token: "access", expires_in: 3599, refresh_token: "refresh", scope: SCOPE });
  mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    asked.push({ url, body: init.body as URLSearchParams });
    return google();
  });
});
afterEach(() => mock.restoreAll());

const post = (what: string, cookie = "", origin: string | null = SITE) =>
  POST(new Request(`${SITE}/api/google/?do=${what}`, { method: "POST", headers: { host: "mathani.example", cookie, ...(origin && { origin }) } }));
const back = (query: Record<string, string>, cookie = "") =>
  GET(new Request(`${SITE}/api/google/?${new URLSearchParams(query)}`, { headers: { host: "mathani.example", cookie } }));
/** A cookie it set, as the browser sends it back. */
const cookieIn = (r: Response, name: string) => r.headers.getSetCookie().find((c) => c.startsWith(`${name}=`))?.split(";")[0] ?? "";

async function begin() {
  const r = await post("start");
  const to = new URL(r.headers.get("location")!);
  return { r, to, cookie: cookieIn(r, "__Secure-sync-start"), state: to.searchParams.get("state")! };
}
async function signIn() {
  const { cookie, state } = await begin();
  const r = await back({ code: "code", state }, cookie);
  return { r, cookie: cookieIn(r, "__Secure-sync") };
}

describe("signing in", () => {
  test("goes to Google for the app's own folder alone, and comes back with a cookie no script can read", async () => {
    const { r, to, cookie, state } = await begin();
    assert.equal(r.status, 303);
    assert.equal(to.origin, "https://accounts.google.com");
    assert.equal(to.searchParams.get("scope"), SCOPE);
    assert.equal(to.searchParams.get("redirect_uri"), `${SITE}/api/google/`);
    const done = await back({ code: "code", state }, cookie);
    assert.equal(done.headers.get("location"), "/bookmarks/#sync=ok");
    assert.equal(createHash("sha256").update(asked[0].body.get("code_verifier")!).digest("base64url"), to.searchParams.get("code_challenge"));
    const set = done.headers.getSetCookie().find((c) => c.startsWith("__Secure-sync="))!;
    for (const part of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/api/google"]) assert.ok(set.includes(part), part);
    assert.ok(!set.includes("refresh") && !set.includes(Buffer.from("refresh").toString("base64url")));
  });
  test("is refused without the state it began with, or with the cookie of another", async () => {
    const { cookie, state } = await begin();
    const other = await begin();
    for (const r of [await back({ code: "c", state }), await back({ code: "c", state: "other" }, cookie), await back({ code: "c", state }, other.cookie), await back({ code: "c", state }, `${cookie}x`.replace("=", "=A"))]) {
      assert.equal(r.headers.get("location"), "/bookmarks/#sync=failed");
      assert.equal(cookieIn(r, "__Secure-sync"), "");
    }
    assert.equal(asked.length, 0);
  });
  test("says so when the reader declines, or leaves the permission unticked, and when Google fails", async () => {
    let { cookie, state } = await begin();
    assert.equal((await back({ error: "access_denied", state }, cookie)).headers.get("location"), "/bookmarks/#sync=denied");
    google = () => Response.json({ access_token: "a", refresh_token: "r", scope: "openid" });
    assert.equal((await back({ code: "c", state }, cookie)).headers.get("location"), "/bookmarks/#sync=denied");
    google = () => Promise.reject(new TypeError("down"));
    ({ cookie, state } = await begin());
    assert.equal((await back({ code: "c", state }, cookie)).headers.get("location"), "/bookmarks/#sync=failed");
  });
});

describe("the access token", () => {
  test("is given for the cookie, and the cookie renewed", async () => {
    const { cookie } = await signIn();
    const r = await post("token", cookie);
    assert.deepEqual(await r.json(), { token: "access", seconds: 3599 });
    assert.equal(asked.at(-1)!.body.get("refresh_token"), "refresh");
    assert.equal(r.headers.get("cache-control"), "no-store");
    assert.ok(cookieIn(r, "__Secure-sync").length > 20);
  });
  test("is not given without it, for a cookie of the other kind, or once access was taken back", async () => {
    assert.equal((await post("token")).status, 401);
    const { cookie } = await begin();
    assert.equal((await post("token", cookie.replace("-start", ""))).status, 401);
    const signed = await signIn();
    google = () => Response.json({ error: "invalid_grant" }, { status: 400 });
    const r = await post("token", signed.cookie);
    assert.equal(r.status, 401);
    assert.equal(cookieIn(r, "__Secure-sync"), "__Secure-sync=");
  });
  test("Google failing signs nobody out", async () => {
    const { cookie } = await signIn();
    google = () => Response.json({ error: "internal" }, { status: 500 });
    const r = await post("token", cookie);
    assert.equal(r.status, 502);
    assert.deepEqual(r.headers.getSetCookie(), []);
  });
});

test("nothing is done for another site's page", async () => {
  const { cookie } = await signIn();
  for (const what of ["start", "token", "leave", "revoke"]) {
    for (const origin of ["https://evil.example", "null", null]) assert.equal((await post(what, cookie, origin)).status, 403);
  }
  assert.equal(asked.length, 1);
});

test("leaving clears this device; taking access back tells Google first", async () => {
  const { cookie } = await signIn();
  assert.equal(cookieIn(await post("leave", cookie), "__Secure-sync"), "__Secure-sync=");
  assert.equal(asked.length, 1);
  google = () => new Response(null, { status: 503 });
  const failed = await post("revoke", cookie);
  assert.equal(failed.status, 502);
  assert.deepEqual(failed.headers.getSetCookie(), []);
  google = () => new Response(null, { status: 200 });
  assert.equal(cookieIn(await post("revoke", cookie), "__Secure-sync"), "__Secure-sync=");
  assert.equal(asked.at(-1)!.url, "https://oauth2.googleapis.com/revoke");
});

test("without its settings, or with too short a secret, it only says so", async () => {
  process.env.SYNC_COOKIE_SECRET = "short";
  assert.equal((await post("start")).status, 503);
  assert.equal((await back({})).status, 503);
});
