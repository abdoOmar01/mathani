// Signing in with Google, for keeping the saved places in the reader's own Drive (src/lib/sync.ts). Google
// gives a page access for an hour; more needs the client secret, so it needs this function. It runs on
// Vercel, beside the static site (a root api/ folder is Vercel's, not Next.js's), and keeps nothing: the
// refresh token is in a cookie of the reader's browser, encrypted, that no script can read. What is saved
// goes from the browser to Drive and never through here.
//
//   POST ?do=start   a form: to Google's page
//   GET              back from it, to /bookmarks/#sync=ok (or =denied, =failed)
//   POST ?do=token   an access token for the page
//   POST ?do=leave   forgets this device
//   POST ?do=revoke  takes back the app's access, on every device
//
// Imports nothing of the site's: Vercel compiles this file by itself.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const SCOPE = "https://www.googleapis.com/auth/drive.appdata";
const PATH = "/api/google/"; // with the last "/": trailingSlash (next.config.ts) redirects to it
const SIGNING_IN = "__Secure-sync-start";
const SIGNED_IN = "__Secure-sync";
const START_SECONDS = 10 * 60;
const KEEP_SECONDS = 400 * 24 * 60 * 60; // the longest browsers allow; renewed with each token

function config() {
  const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret, SYNC_COOKIE_SECRET: cookie } = process.env;
  if (!id || !secret || !cookie || cookie.length < 32) return null;
  return { id, secret, key: createHash("sha256").update(cookie).digest() };
}
type Config = NonNullable<ReturnType<typeof config>>;

/** Encrypted for one cookie: its name is bound in, so that one cannot be passed off as the other. */
function seal(value: unknown, name: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(name));
  return Buffer.concat([iv, cipher.update(JSON.stringify(value), "utf8"), cipher.final(), cipher.getAuthTag()]).toString("base64url");
}

function unseal<T>(request: Request, name: string, key: Buffer): T | null {
  const cookie = request.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(`${name}=`));
  if (!cookie) return null;
  try {
    const raw = Buffer.from(cookie.slice(name.length + 1), "base64url");
    const open = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(name)).setAuthTag(raw.subarray(-16));
    return JSON.parse(Buffer.concat([open.update(raw.subarray(12, -16)), open.final()]).toString("utf8")) as T;
  } catch {
    return null; // cut short, tampered with, or of another secret
  }
}

const cookieOf = (name: string, value: string, seconds: number) => `${name}=${value}; Path=${PATH.slice(0, -1)}; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;
const gone = (name: string) => cookieOf(name, "", 0);

function reply(status: number, body: unknown, cookies: string[] = [], location?: string): Response {
  const headers = new Headers({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
  for (const c of cookies) headers.append("set-cookie", c);
  if (location) headers.set("location", location);
  return body === null ? new Response(null, { status, headers }) : Response.json(body, { status, headers });
}

/** The site's address as the browser sees it. */
function originOf(request: Request): string {
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  return `${/^localhost(:|$)/.test(host) ? "http" : "https"}://${host}`;
}

const askGoogle = (path: "token" | "revoke", body: Record<string, string>) =>
  fetch(`https://oauth2.googleapis.com/${path}`, { method: "POST", body: new URLSearchParams(body), signal: AbortSignal.timeout(8000) });

interface Tokens {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  error?: string;
}

function start(request: Request, { id, key }: Config): Response {
  const state = randomBytes(24).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const query = new URLSearchParams({
    client_id: id,
    redirect_uri: originOf(request) + PATH,
    response_type: "code",
    scope: SCOPE,
    access_type: "offline",
    prompt: "consent", // without it, a second device is given no refresh token
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  });
  const cookie = seal({ state, verifier, until: Date.now() + START_SECONDS * 1000 }, SIGNING_IN, key);
  return reply(303, null, [cookieOf(SIGNING_IN, cookie, START_SECONDS)], `https://accounts.google.com/o/oauth2/v2/auth?${query}`);
}

/** Back from Google's page, with a code to exchange for the tokens. */
export async function GET(request: Request): Promise<Response> {
  const c = config();
  if (!c) return reply(503, { error: "not-configured" });
  const back = (how: string, cookies: string[] = []) => reply(303, null, [gone(SIGNING_IN), ...cookies], `/bookmarks/#sync=${how}`);
  const query = new URL(request.url).searchParams;
  const began = unseal<{ state: string; verifier: string; until: number }>(request, SIGNING_IN, c.key);
  if (!began || began.until < Date.now() || query.get("state") !== began.state) return back("failed");
  const code = query.get("code");
  if (!code) return back(query.get("error") === "access_denied" ? "denied" : "failed");
  try {
    const response = await askGoogle("token", {
      client_id: c.id,
      client_secret: c.secret,
      grant_type: "authorization_code",
      code,
      code_verifier: began.verifier,
      redirect_uri: originOf(request) + PATH,
    });
    const tokens = (await response.json()) as Tokens;
    if (!response.ok || !tokens.refresh_token) return back("failed");
    if (!tokens.scope?.split(" ").includes(SCOPE)) return back("denied"); // signed in, with the box left unticked
    return back("ok", [cookieOf(SIGNED_IN, seal(tokens.refresh_token, SIGNED_IN, c.key), KEEP_SECONDS)]);
  } catch {
    return back("failed");
  }
}

async function token(request: Request, c: Config): Promise<Response> {
  const refresh = unseal<string>(request, SIGNED_IN, c.key);
  if (!refresh) return reply(401, { error: "signed-out" });
  try {
    const response = await askGoogle("token", { client_id: c.id, client_secret: c.secret, grant_type: "refresh_token", refresh_token: refresh });
    const tokens = (await response.json()) as Tokens;
    if (tokens.error === "invalid_grant") return reply(401, { error: "signed-out" }, [gone(SIGNED_IN)]); // taken back, or expired
    if (!response.ok || !tokens.access_token) return reply(502, { error: "google" });
    return reply(200, { token: tokens.access_token, seconds: tokens.expires_in ?? 3600 }, [cookieOf(SIGNED_IN, seal(refresh, SIGNED_IN, c.key), KEEP_SECONDS)]);
  } catch {
    return reply(502, { error: "google" });
  }
}

async function revoke(request: Request, { key }: Config): Promise<Response> {
  const refresh = unseal<string>(request, SIGNED_IN, key);
  if (refresh) {
    const done = await askGoogle("revoke", { token: refresh }).then((r) => r.ok || r.status === 400, () => false); // 400: it was already
    if (!done) return reply(502, { error: "google" });
  }
  return reply(200, { ok: true }, [gone(SIGNED_IN)]);
}

export async function POST(request: Request): Promise<Response> {
  const c = config();
  if (!c) return reply(503, { error: "not-configured" });
  // Only from the site's own pages: another site's form would come with the reader's cookie, or sign them in.
  if (request.headers.get("origin") !== originOf(request)) return reply(403, { error: "origin" });
  switch (new URL(request.url).searchParams.get("do")) {
    case "start":
      return start(request, c);
    case "token":
      return token(request, c);
    case "leave":
      return reply(200, { ok: true }, [gone(SIGNED_IN)]);
    case "revoke":
      return revoke(request, c);
    default:
      return reply(400, { error: "unknown" });
  }
}
