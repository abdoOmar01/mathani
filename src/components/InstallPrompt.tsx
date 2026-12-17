"use client";

import { useEffect, useState } from "react";
import { readPref, writePref } from "@/lib/prefs";

const DISMISS_KEY = "install-dismissed";

/** Chromium's install prompt (not in the DOM typings). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Offer = { kind: "prompt"; event: BeforeInstallPromptEvent } | { kind: "ios" };

const standalone = () =>
  matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

// iPhone and iPad (which reports itself as a Mac with a touch screen). Safari there has no install
// prompt: the reader adds the site from the share menu.
const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);

/**
 * Offers to install the site as an app on the reader's phone: Android and desktop Chromium show their
 * own install dialog from a button; iPhone and iPad get the steps. Nothing is shown once the app
 * is installed (opened from the home screen), or after the reader closes the offer.
 */
export function InstallPrompt() {
  const [offer, setOffer] = useState<Offer | null>(null);

  useEffect(() => {
    if (standalone() || readPref(DISMISS_KEY)) return;
    const onPrompt = (e: Event) => {
      e.preventDefault(); // shown from our button instead of the browser's mini-infobar
      setOffer({ kind: "prompt", event: e as BeforeInstallPromptEvent });
    };
    const onInstalled = () => setOffer(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the platform is only known in the browser
    if (isIos()) setOffer({ kind: "ios" });
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!offer) return null;

  const dismiss = () => {
    writePref(DISMISS_KEY, "1");
    setOffer(null);
  };
  const install = async () => {
    if (offer.kind !== "prompt") return;
    await offer.event.prompt();
    const { outcome } = await offer.event.userChoice;
    if (outcome === "accepted") setOffer(null);
  };

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-sm">
      <svg viewBox="0 0 24 24" className="size-6 shrink-0 text-accent" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="6" y="2" width="12" height="20" rx="2" />
        <path d="M12 7v7m-3-3 3 3 3-3" />
      </svg>
      <p className="flex-1 min-w-0">
        <span className="block font-bold">ثبّت التطبيق على هاتفك</span>
        <span className="block text-xs text-muted">
          {offer.kind === "ios"
            ? "في Safari: اضغط زر المشاركة ثم «إضافة إلى الشاشة الرئيسية»."
            : "يفتح من الشاشة الرئيسية بملء الشاشة، ويعمل دون اتصال في الصفحات التي قرأتها."}
        </span>
      </p>
      {offer.kind === "prompt" && (
        <button onClick={install} className="shrink-0 rounded-full bg-accent text-surface px-4 py-1.5 font-bold">
          تثبيت
        </button>
      )}
      <button onClick={dismiss} aria-label="إغلاق" className="shrink-0 size-8 grid place-items-center rounded-lg text-muted hover:text-foreground hover:bg-accent-soft">
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  );
}
