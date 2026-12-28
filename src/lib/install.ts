// Installing the site as an app, for InstallPrompt. Chromium says that the site can be installed with a
// beforeinstallprompt event, once per page load and when it sees fit: on a first visit only after a tap and
// about half a minute, by when the reader has often gone from the home page to a mushaf page. So the event is
// caught in <head> on every page, and kept for the home page.
import { subscribePrefs } from "./prefs.ts";

/** Set once the app has been installed from this browser. */
export const INSTALLED_KEY = "app-installed";
const INSTALL_EVENT = "install-offer-change";
const KEPT = "__installPrompt";

/** Chromium's install prompt (not in the DOM typings). */
export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
type InstallWindow = Window & { [KEPT]?: BeforeInstallPromptEvent | null };

/** Runs in <head> (layout.tsx). preventDefault: offered from our button, not the browser's mini-infobar. */
export const installBootScript =
  `(function(w){function keep(e){w.${KEPT}=e;w.dispatchEvent(new Event(${JSON.stringify(INSTALL_EVENT)}))}` +
  `w.addEventListener("beforeinstallprompt",function(e){e.preventDefault();keep(e)});` +
  `w.addEventListener("appinstalled",function(){try{localStorage.setItem(${JSON.stringify(INSTALLED_KEY)},"1")}catch(e){}keep(null)})})(window)`;

export const installPrompt = () => (window as InstallWindow)[KEPT] ?? null;

/** Forgets the prompt: each can be shown only once. The browser may send another. */
export function clearInstallPrompt() {
  (window as InstallWindow)[KEPT] = null;
  window.dispatchEvent(new Event(INSTALL_EVENT));
}

export function subscribeInstall(onChange: () => void) {
  window.addEventListener(INSTALL_EVENT, onChange);
  const unsubscribe = subscribePrefs(onChange);
  return () => {
    window.removeEventListener(INSTALL_EVENT, onChange);
    unsubscribe();
  };
}

/** The phones whose readers can be told how to install the site by hand. */
export function installHelp(userAgent: string, maxTouchPoints: number): "ios" | "android" | null {
  // An iPad reports itself as a Mac, with a touch screen.
  if (/iPhone|iPad|iPod/.test(userAgent) || (userAgent.includes("Macintosh") && maxTouchPoints > 1)) return "ios";
  return userAgent.includes("Android") ? "android" : null;
}
