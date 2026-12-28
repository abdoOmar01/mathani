import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { INSTALLED_KEY, clearInstallPrompt, installBootScript, installHelp, installPrompt, subscribeInstall } from "./install.ts";

/** Runs `check` in a page where the boot script has run. */
function inPage(check: (page: { window: EventTarget; stored: Map<string, string> }) => void) {
  const window = new EventTarget();
  const stored = new Map<string, string>();
  const localStorage = { setItem: (key: string, value: string) => stored.set(key, value) };
  runInNewContext(installBootScript, { window, localStorage, Event });
  const globals = globalThis as { window?: unknown };
  const before = globals.window;
  globals.window = window;
  try {
    check({ window, stored });
  } finally {
    globals.window = before;
  }
}

test("the install prompt is kept for a component mounted after it came", () => {
  inPage(({ window }) => {
    assert.equal(installPrompt(), null);
    const event = new Event("beforeinstallprompt", { cancelable: true });
    window.dispatchEvent(event);
    assert.equal(installPrompt(), event);
    assert.ok(event.defaultPrevented);
  });
});

test("a mounted component is told when the prompt comes and when it is used", () => {
  inPage(({ window }) => {
    let changes = 0;
    const unsubscribe = subscribeInstall(() => changes++);
    window.dispatchEvent(new Event("beforeinstallprompt"));
    assert.equal(changes, 1);
    clearInstallPrompt();
    assert.equal(changes, 2);
    assert.equal(installPrompt(), null);
    unsubscribe();
    window.dispatchEvent(new Event("beforeinstallprompt"));
    assert.equal(changes, 2);
  });
});

test("once installed, the prompt is dropped and the installation remembered", () => {
  inPage(({ window, stored }) => {
    window.dispatchEvent(new Event("beforeinstallprompt"));
    window.dispatchEvent(new Event("appinstalled"));
    assert.equal(installPrompt(), null);
    assert.equal(stored.get(INSTALLED_KEY), "1");
  });
});

test("steps are given on Android, iPhone and iPad", () => {
  const android = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko)";
  assert.equal(installHelp(`${android} Chrome/140.0.0.0 Mobile Safari/537.36`, 5), "android");
  assert.equal(installHelp("Mozilla/5.0 (Linux; Android 9; SM-J530F; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36", 5), "android");
  assert.equal(installHelp("Mozilla/5.0 (Android 13; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0", 5), "android");
  assert.equal(installHelp("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15", 5), "ios");
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
  assert.equal(installHelp(mac, 5), "ios");
  assert.equal(installHelp(mac, 0), null);
  assert.equal(installHelp("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36", 10), null);
});
