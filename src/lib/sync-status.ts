// Whether this device syncs, and how the last time went. Apart from sync.ts, which is loaded only on
// devices that do.
import { readPref, writePref } from "./prefs.ts"; // relative, so node --test can load this module

/** Built for a host with the sign-in function (api/google.ts) and its settings; others show nothing of syncing. */
export const SYNC_OFFERED = process.env.NEXT_PUBLIC_GOOGLE_SYNC === "1";
export const SYNC_KEY = "sync";

/**
 * What stopped it: access was taken back or ran out ("signed-out"); this app is older than the one that
 * wrote the copy ("newer"); the copy cannot be read ("bad"); no room on this device ("full"); or else.
 */
const PROBLEMS = ["signed-out", "newer", "bad", "full", "failed"] as const;
export type Problem = (typeof PROBLEMS)[number];
export interface SyncStatus {
  /** When it last succeeded (ms), 0: not yet. */
  at: number;
  problem?: Problem;
}

/** Null: this device does not sync. */
export function parseStatus(raw: string | null): SyncStatus | null {
  try {
    const s = JSON.parse(raw ?? "null") as SyncStatus | null;
    if (!s || typeof s.at !== "number") return null;
    return PROBLEMS.includes(s.problem as Problem) ? { at: s.at, problem: s.problem } : { at: s.at };
  } catch {
    return null;
  }
}
export const readStatus = () => parseStatus(readPref(SYNC_KEY));
export const writeStatus = (s: SyncStatus | null) => writePref(SYNC_KEY, JSON.stringify(s));
