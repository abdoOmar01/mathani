// Keeps the khatma, the place last read, the bookmarks and the notes the same on the reader's devices, through one file in the
// app's own hidden folder of their Google Drive. How two copies are merged is in sync-merge.ts; signing in
// is in api/google.ts. The page talks to Drive itself. Loaded only on devices that sync (SyncRunner).
import { withBase } from "./base-path.ts"; // relative, so node --test can load this module
import { KHATMA_KEY, readKhatma } from "./khatma.ts";
import { CHANGE_EVENT, LAST_READ_KEY, parseLastRead, readPref, writePref } from "./prefs.ts";
import { BOOKMARKS_KEY, NOTES_KEY, parseBookmarks, parseNotes } from "./saved.ts";
import { fileOf, forgetRemoved, merge, noteChanges, parseEntries, parseFile, sameEntries, savedOf, type Entries, type Saved } from "./sync-merge.ts";
import { readStatus, writeStatus, type Problem } from "./sync-status.ts";

/** What this device had at its last sync, with its changes since; and the md5 of the file it is all in ("": not all of it is). */
export const STATE_KEY = "sync-state";
const FILE = "saved.json";
const DRIVE = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";

class Stopped extends Error {
  readonly problem: Problem;
  constructor(problem: Problem) {
    super(problem);
    this.problem = problem;
  }
}

/** One at a time among the open tabs. (async: Node.js, in the tests, never lets go of a lock whose function throws at once.) */
const alone = <T>(name: string, fn: () => T | Promise<T>): Promise<T> => {
  const run = async () => fn();
  return navigator.locks ? (navigator.locks.request(name, run) as Promise<T>) : run();
};

// ---------- this device ----------

const readSaved = (): Saved => ({
  khatma: readKhatma(),
  place: parseLastRead(readPref(LAST_READ_KEY)),
  bookmarks: parseBookmarks(readPref(BOOKMARKS_KEY)),
  notes: parseNotes(readPref(NOTES_KEY)),
});

function readState(): { entries: Entries | null; md5: string } {
  try {
    const s = JSON.parse(readPref(STATE_KEY) ?? "null") as { entries?: unknown; md5?: unknown } | null;
    if (s?.entries) return { entries: parseEntries(s.entries), md5: typeof s.md5 === "string" ? s.md5 : "" };
  } catch {
    // unreadable: as if it had never synced, which removes nothing
  }
  return { entries: null, md5: "" };
}

/** writePref() does not say when there is no room. Taken for written, what is missing would then look removed by the reader. */
function store(key: string, value: string) {
  if (readPref(key) === value) return;
  writePref(key, value);
  if (readPref(key) !== value) throw new Stopped("full");
}
const storeState = (entries: Entries, md5: string) => store(STATE_KEY, JSON.stringify({ entries, md5 }));

/** Notes what the reader has changed, with the time: so that it counts from then, though it is sent later. */
export const noteNow = () =>
  alone("sync-store", () => {
    const { entries } = readState();
    if (!entries) return;
    const next = noteChanges(entries, readSaved(), Date.now());
    if (!sameEntries(next, entries)) storeState(next, "");
  });

/** Merges in what came from Drive, and shows it. Read and written in one go: nothing the reader does falls between. */
const takeIn = (remote: Entries | null) =>
  alone("sync-store", () => {
    const saved = readSaved();
    const now = Date.now();
    const { entries: known, md5 } = readState();
    const mine = noteChanges(known, saved, now);
    const all = forgetRemoved(remote ? merge(mine, remote) : mine, now);
    const next = savedOf(all);
    if (!sameEntries(noteChanges(all, saved, now), all)) {
      if (next.khatma || saved.khatma) store(KHATMA_KEY, JSON.stringify(next.khatma));
      store(BOOKMARKS_KEY, JSON.stringify(next.bookmarks));
      store(NOTES_KEY, JSON.stringify(next.notes));
    }
    if (next.place && !sameEntries({ r: { t: 0, v: next.place } }, { r: { t: 0, v: saved.place } })) store(LAST_READ_KEY, JSON.stringify(next.place));
    // Last: until it is stored, the file is read again.
    const unsent = remote ? !sameEntries(all, remote) : !known || !sameEntries(all, known) || !md5;
    storeState(all, unsent ? "" : md5);
    return { all, unsent };
  });

// ---------- Google ----------

let access: { token: string; until: number } | null = null;
const ask = (what: string) => fetch(`${withBase("/api/google/")}?do=${what}`, { method: "POST", cache: "no-store" });

async function tokenOf(): Promise<string> {
  if (access && access.until > Date.now()) return access.token;
  const response = await ask("token");
  if (response.status === 401) throw new Stopped("signed-out");
  if (!response.ok) throw new Stopped("failed");
  const { token, seconds } = (await response.json()) as { token: string; seconds: number };
  access = { token, until: Date.now() + (seconds - 60) * 1000 };
  return token;
}

async function drive(url: string, init: RequestInit = {}): Promise<Response> {
  for (let again = false; ; again = true) {
    const response = await fetch(url, { ...init, cache: "no-store", headers: { ...init.headers, authorization: `Bearer ${await tokenOf()}` } });
    if (response.ok) return response;
    if (response.status === 401 && !again) {
      access = null; // taken back, or ended early: a new one says which
      continue;
    }
    throw response.status === 404 ? new Gone() : new Stopped("failed");
  }
}
/** The file was deleted since it was listed. */
class Gone extends Error {}

interface DriveFile {
  id: string;
  md5Checksum: string;
}

/** The file; more than one if two devices each made it, the oldest first. */
async function listFiles(): Promise<DriveFile[]> {
  const query = new URLSearchParams({ spaces: "appDataFolder", q: `name = '${FILE}' and trashed = false`, orderBy: "createdTime", fields: "files(id,md5Checksum)" });
  return ((await (await drive(`${DRIVE}?${query}`)).json()) as { files: DriveFile[] }).files;
}

async function readFile(id: string): Promise<Entries> {
  const entries = parseFile(await (await drive(`${DRIVE}/${encodeURIComponent(id)}?alt=media`)).text());
  if (typeof entries === "string") throw new Stopped(entries); // left as it is
  return entries;
}

async function writeFile(id: string | undefined, entries: Entries): Promise<DriveFile> {
  const text = JSON.stringify(fileOf(entries));
  const json = { "content-type": "application/json; charset=UTF-8" };
  if (id) return (await drive(`${UPLOAD}/${encodeURIComponent(id)}?uploadType=media&fields=id,md5Checksum`, { method: "PATCH", headers: json, body: text })).json();
  const edge = `mathani-${crypto.randomUUID()}`;
  const part = (body: string) => `--${edge}\r\ncontent-type: ${json["content-type"]}\r\n\r\n${body}\r\n`;
  const body = `${part(JSON.stringify({ name: FILE, parents: ["appDataFolder"] }))}${part(text)}--${edge}--`;
  return (await drive(`${UPLOAD}?uploadType=multipart&fields=id,md5Checksum`, { method: "POST", headers: { "content-type": `multipart/related; boundary=${edge}` }, body })).json();
}

const removeFile = (id: string) =>
  drive(`${DRIVE}/${encodeURIComponent(id)}`, { method: "DELETE" }).catch((err) => {
    if (!(err instanceof Gone)) throw err;
  });

// ---------- syncing ----------

async function once() {
  await noteNow();
  const files = await listFiles();
  const { entries: known, md5 } = readState();
  // A single file, the one this device last read or wrote: there is nothing new in it.
  const nothingNew = !!known && !!md5 && files.length === 1 && files[0].md5Checksum === md5;
  const remotes = nothingNew ? [] : await Promise.all(files.map((f) => readFile(f.id)));
  const { all, unsent } = await takeIn(nothingNew ? null : remotes.reduce(merge, {}));
  let kept: DriveFile | undefined = files[0];
  if (unsent || files.length !== 1) kept = await writeFile(files[0]?.id, all);
  for (const f of files.slice(1)) await removeFile(f.id); // its entries are in the first by now
  await alone("sync-store", () => {
    const now = readState().entries;
    // Unless something was changed while it was being sent.
    if (now && sameEntries(now, all)) storeState(now, kept.md5Checksum);
  });
}

/** Syncs now. How it went is in the status (sync-status.ts); without a network it says nothing, and is tried again later. */
export const syncNow = (): Promise<void> =>
  alone("sync", async () => {
    if (!readStatus()) return; // turned off in another tab
    try {
      await once().catch((err) => {
        if (err instanceof Gone) return once();
        throw err;
      });
      if (readStatus()) writeStatus({ at: Date.now() });
    } catch (err) {
      const was = readStatus();
      if (was && err instanceof Stopped) writeStatus({ at: was.at, problem: err.problem });
      else if (!(err instanceof TypeError)) console.error(err); // a TypeError: fetch() found no network
    }
  });

/** What was saved stays, here and in Drive. */
function forgetSync() {
  access = null;
  writeStatus(null);
  writePref(STATE_KEY, "null");
}

/** Stops on this device. */
export const leave = () =>
  alone("sync", async () => {
    await ask("leave").catch(() => {}); // with no network the cookie stays, unused
    forgetSync();
  });

/**
 * Deletes the copy in Drive, and stops on every device: were they still let in, they would put it back.
 * Returns whether it was done.
 */
export const removeCopy = (): Promise<boolean> =>
  alone("sync", async () => {
    try {
      for (const f of await listFiles()) await removeFile(f.id);
      if (!(await ask("revoke")).ok) return false;
      forgetSync();
      return true;
    } catch {
      return false;
    }
  });

const AGAIN_MS = 60_000;
const SETTLED_MS = 5_000;
/** The place changes with every page: it is sent at most this often, and as the app is left. */
const PLACE_MS = 30_000;

/** Syncs as the app is opened or come back to, and a little after each change. Returns what stops it. */
export function startSync(): () => void {
  let last = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const rawSaved = () => [KHATMA_KEY, BOOKMARKS_KEY, NOTES_KEY].map(readPref).join("\n");
  let seen = rawSaved();
  let seenPlace = readPref(LAST_READ_KEY);

  const sync = () => {
    clearTimeout(timer);
    timer = undefined;
    last = Date.now();
    void syncNow();
  };
  const lookAgain = () => {
    if (document.visibilityState === "visible" ? Date.now() - last > AGAIN_MS : timer) sync(); // leaving: what waits goes now
  };
  const changed = () => {
    const raw = rawSaved();
    const place = readPref(LAST_READ_KEY);
    const placeOnly = raw === seen;
    if (placeOnly && place === seenPlace) return;
    seen = raw;
    seenPlace = place;
    void noteNow().catch(() => {}); // no room: syncing says so
    if (placeOnly && timer) return; // it goes with what waits
    clearTimeout(timer);
    timer = setTimeout(sync, placeOnly ? PLACE_MS : SETTLED_MS);
  };
  const events = [
    [document, "visibilitychange", lookAgain],
    [window, "online", sync],
    [window, CHANGE_EVENT, changed],
  ] as const;
  for (const [target, name, fn] of events) target.addEventListener(name, fn);
  sync();
  return () => {
    clearTimeout(timer);
    for (const [target, name, fn] of events) target.removeEventListener(name, fn);
  };
}
