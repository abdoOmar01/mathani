"use client";

import { useEffect } from "react";
import { withBase } from "@/lib/base-path";

/** Registers public/sw.js in production builds so visited pages work offline. */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register(withBase("/sw.js"), { scope: withBase("/"), updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}
