"use client";

import { useEffect } from "react";
import { useSyncStatus } from "@/components/useSyncStatus";

/** Syncs while the app is open, on a device that was asked to; on others not even its code is loaded. */
export function SyncRunner() {
  const on = !!useSyncStatus();
  useEffect(() => {
    if (!on) return;
    let stop: (() => void) | undefined;
    let left = false;
    void import("@/lib/sync").then((m) => {
      if (!left) stop = m.startSync();
    }, () => {}); // offline, and not saved yet
    return () => {
      left = true;
      stop?.();
    };
  }, [on]);
  return null;
}
