import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { SETTINGS_KEY, THEME_COLORS, applySettings, parseSettings, settingsBootScript } from "./prefs.ts";

class FakeMeta {
  id = "";
  name = "";
  content = "";
  attributes: Record<string, string> = {};
  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
  }
}

/** As much of a page as the settings touch: <html>, and a <head> that takes the override first. */
function fakePage() {
  const head: FakeMeta[] = [];
  const document = {
    documentElement: { dataset: {} as Record<string, string>, style: { setProperty() {} } },
    createElement: () => new FakeMeta(),
    getElementById: (id: string) => head.find((m) => m.id === id) ?? null,
    head: { prepend: (m: FakeMeta) => head.unshift(m) },
  };
  return { head, document };
}

function boot(theme: string) {
  const { head, document } = fakePage();
  const localStorage = { getItem: (key: string) => (key === SETTINGS_KEY ? JSON.stringify({ theme }) : null) };
  runInNewContext(settingsBootScript, { document, localStorage });
  return head;
}

function apply(theme: string) {
  const { head, document } = fakePage();
  const globals = globalThis as { document?: unknown };
  const before = globals.document;
  globals.document = document;
  try {
    applySettings(parseSettings(JSON.stringify({ theme })));
  } finally {
    globals.document = before;
  }
  return head;
}

// `property` is what keeps React from taking the override for its own tag, see prefs.ts.
for (const [how, run] of [["before first paint", boot], ["from the settings", apply]] as const) {
  test(`a picked theme's bar colour, set ${how}, is a tag React does not take for its own`, () => {
    for (const [theme, color] of Object.entries(THEME_COLORS)) {
      const [meta, ...rest] = run(theme);
      assert.equal(rest.length, 0);
      assert.equal(meta.name, "theme-color");
      assert.equal(meta.content, color);
      assert.equal(meta.attributes.property, "theme-color");
    }
  });
  test(`the system theme leaves the bar's colour to the page's own tags, set ${how}`, () => {
    assert.deepEqual(run("system"), []);
  });
}
