"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { INSTALLED_KEY, clearInstallPrompt, installHelp, installPrompt, subscribeInstall } from "@/lib/install";
import { readPref, writePref } from "@/lib/prefs";

const DISMISS_KEY = "install-dismissed";
/** How long the browser's prompt is waited for before the steps for Android are shown in its place. */
const PROMPT_WAIT_MS = 2000;

const standalone = () =>
  matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

const HELP = {
  ios: "في Safari: اضغط زر المشاركة ثم «إضافة إلى الشاشة الرئيسية».",
  android: "من قائمة المتصفح ⋮ اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». وإن فتحتَ الرابط داخل تطبيق آخر فافتحه في Chrome أولًا.",
};

/**
 * Offers to install the site as an app on the reader's phone: Android and desktop Chromium show their
 * own install dialog from a button, once the browser allows it (src/lib/install.ts); until then Android
 * gets the steps, as iPhone and iPad do, where Safari has no install prompt. Nothing is shown in the app
 * itself (opened from the home screen), or after the reader closes the offer.
 */
export function InstallPrompt() {
  const hidden = useSyncExternalStore(subscribeInstall, () => standalone() || !!readPref(DISMISS_KEY), () => true);
  const installed = useSyncExternalStore(subscribeInstall, () => !!readPref(INSTALLED_KEY), () => true);
  const prompt = useSyncExternalStore(subscribeInstall, installPrompt, () => null);
  const [closed, setClosed] = useState(false); // for this visit, where the browser stores nothing
  const [help, setHelp] = useState<keyof typeof HELP | null>(null);

  useEffect(() => {
    const kind = installHelp(navigator.userAgent, navigator.maxTouchPoints);
    const timer = setTimeout(() => setHelp(kind), kind === "android" ? PROMPT_WAIT_MS : 0);
    return () => clearTimeout(timer);
  }, []);

  if (hidden || closed || !(prompt || (help && !installed))) return null;

  const dismiss = () => {
    writePref(DISMISS_KEY, "1");
    setClosed(true);
  };
  const install = async () => {
    if (!prompt) return;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === "accepted") writePref(INSTALLED_KEY, "1"); // before appinstalled, which comes once it is done
    clearInstallPrompt();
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
          {prompt || !help ? "يفتح من الشاشة الرئيسية بملء الشاشة، ويعمل دون اتصال في الصفحات التي قرأتها." : HELP[help]}
        </span>
      </p>
      {prompt && (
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
