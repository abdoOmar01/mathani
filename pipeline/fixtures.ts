// Synthetic Content Sync copies of the three tafsirs, for tests and for building the site without
// Quran Foundation credentials (CI, local UI work). Never deploy a site built from them: their
// "tafsir" is a placeholder line per passage.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { TAFSIRS } from "./common.ts";

/** The QF_ENV name synthetic copies are kept under (data/qf-sync/<env>/), apart from real ones. */
export const SYNTHETIC_ENV = "synthetic";

/**
 * Writes a synced copy of every tafsir under `<dataDir>/qf-sync/<env>/`, covering all 6236
 * verses: in each surah, verses are grouped in pairs where possible, and the second verse of a
 * pair gets an empty-text row, like the real API. Each passage's HTML carries markup the build
 * must strip (an event handler, a script). Needs `<dataDir>/raw/quran-data.xml`.
 */
export function writeSyntheticSync(dataDir: string, { env = SYNTHETIC_ENV, syncedAt = new Date() } = {}) {
  const meta = readFileSync(join(dataDir, "raw", "quran-data.xml"), "utf8");
  const counts = [...meta.matchAll(/<sura index="(\d+)" ayas="(\d+)"/g)].map((m) => Number(m[2]));
  for (const { qfResourceId: id } of TAFSIRS) {
    const rows: Record<string, unknown> = {};
    let vid = 1;
    counts.forEach((n, si) => {
      for (let a = 1; a <= n; a += 2) {
        const end = Math.min(a + 1, n);
        const span = { group_verse_key_from: `${si + 1}:${a}`, group_verse_key_to: `${si + 1}:${end}`, start_verse_id: vid, end_verse_id: vid + end - a };
        rows[`${id}-${vid}`] = { id: vid, ...span, text: `<p onclick="x()">تفسير ${si + 1}:${a}</p><script>bad()</script>` };
        if (end > a) rows[`${id}-${vid + 1}`] = { id: vid + 1, ...span, text: "" };
        vid += end - a + 1;
      }
    });
    const dir = join(dataDir, "qf-sync", env, `tafsirs-${id}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "rows.json"), JSON.stringify(rows));
    writeFileSync(
      join(dir, "state.json"),
      JSON.stringify({ env, resourceGroup: "tafsirs", resourceId: id, filter: `tafsirs:${id}`, syncToken: "T", lastSyncAt: syncedAt.toISOString(), deleted: false, keyAliases: {} }),
    );
  }
}
