// After `next build`: completes the static export in out/.
// 1. The old ayah URLs (/surah/2/255/) from shared links, bookmarks and search engines lead to the
//    ayah page (/ayah/?s=2&a=255). Each is a tiny HTML file (a redirect, not a Next.js page:
//    6236 prerendered pages were most of the export's size).
// 2. /data/manifest.json gets the size of the 604 mushaf pages, for the offline download.
// Usage: node pipeline/ayah-redirects.ts   (run by `npm run build` as postbuild)
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DB_PATH, ROOT } from "./common.ts";

const OUT = join(ROOT, "out");
const BASE = process.env.NEXT_PUBLIC_BASE_PATH?.replace(/\/$/, "") ?? "";
if (!existsSync(join(OUT, "ayah", "index.html"))) throw new Error("out/ayah/index.html missing: run `next build` first");

const AR = "٠١٢٣٤٥٦٧٨٩";
const arNum = (n: number) => String(n).replace(/\d/g, (d) => AR[Number(d)]);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

const db = new DatabaseSync(DB_PATH, { readOnly: true });
const surahs = db.prepare("SELECT id, name_ar, ayah_count FROM surahs ORDER BY id").all() as {
  id: number;
  name_ar: string;
  ayah_count: number;
}[];
db.close();

let n = 0;
for (const s of surahs) {
  for (let a = 1; a <= s.ayah_count; a++) {
    const to = `${BASE}/ayah/?s=${s.id}&a=${a}`;
    const title = esc(`تفسير سورة ${s.name_ar} الآية ${arNum(a)}`);
    const dir = join(OUT, "surah", String(s.id), String(a));
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, "index.html"),
      `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${title}</title>` +
        `<meta name="robots" content="noindex"><link rel="canonical" href="${to}">` +
        `<meta http-equiv="refresh" content="0;url=${to}"><script>location.replace(${JSON.stringify(to)})</script>` +
        `</head><body><a href="${to}">${title}</a></body></html>`,
    );
    n++;
  }
}
console.log(`ayah redirects: ${n} files in out/surah/<s>/<a>/`);

const manifestPath = join(OUT, "data", "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
manifest.pagesBytes = 0;
for (let p = 1; p <= 604; p++) manifest.pagesBytes += statSync(join(OUT, "page", String(p), "index.html")).size;
writeFileSync(manifestPath, JSON.stringify(manifest));
console.log(`manifest: mushaf pages ${(manifest.pagesBytes / 1e6).toFixed(1)} MB`);
