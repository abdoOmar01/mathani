"use client";

import { useSyncExternalStore } from "react";
import { readPref, subscribePrefs } from "@/lib/prefs";
import { SYNC_KEY, SYNC_OFFERED, parseStatus, type SyncStatus } from "@/lib/sync-status";

/** The status, as it changes; undefined until it is known (the page as it was built). */
export function useSyncStatus(): SyncStatus | null | undefined {
  const raw = useSyncExternalStore(subscribePrefs, () => readPref(SYNC_KEY), () => undefined);
  return raw === undefined ? undefined : SYNC_OFFERED ? parseStatus(raw) : null;
}
