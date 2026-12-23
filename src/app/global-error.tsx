"use client";

import { useEffect } from "react";
import { withBase } from "@/lib/base-path";
import { CANT_LOAD, CANT_LOAD_CSS, CANT_LOAD_MARK } from "@/lib/cant-load";
import { applySettings, parseSettings, readPref, SETTINGS_KEY } from "@/lib/prefs";

/** The layout itself broke: a page of its own, without the app's styles (as /unavailable.html). */
export default function GlobalError({ error }: { error: unknown }) {
  useEffect(() => {
    console.error(error);
    applySettings(parseSettings(readPref(SETTINGS_KEY))); // the reader's theme
  }, [error]);

  return (
    <html lang="ar" dir="rtl">
      <head>
        <title>{`${CANT_LOAD.title} | مثاني`}</title>
        <style dangerouslySetInnerHTML={{ __html: CANT_LOAD_CSS }} />
      </head>
      <body>
        <main>
          <div dangerouslySetInnerHTML={{ __html: CANT_LOAD_MARK }} />
          <h1>{CANT_LOAD.title}</h1>
          <p>{CANT_LOAD.broken}</p>
          <div className="row">
            <button type="button" className="main" onClick={() => location.reload()}>
              {CANT_LOAD.retry}
            </button>
            <button type="button" onClick={() => history.back()}>
              {CANT_LOAD.back}
            </button>
            {/* Not <Link>: the router may be what broke. */}
            <button type="button" onClick={() => location.assign(withBase("/"))}>
              {CANT_LOAD.home}
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
