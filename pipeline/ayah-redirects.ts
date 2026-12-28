// After `next build`: completes the static export in out/.
// 1. The old ayah URLs (/surah/2/255/) from shared links, bookmarks and search engines lead to the
//    ayah page (/ayah/?s=2&a=255). Each is a tiny HTML file (a redirect, not a Next.js page:
//    6236 prerendered pages were most of the export's size). Vercel does not serve files added after the
//    build: there vercel.json has the redirect.
// 2. /data/manifest.json gets the files of the 604 mushaf pages, for the offline download: each page's
//    HTML, to open it, and the payloads Next.js preloads, to turn to it; and the size of all it names.
// 3. Of the two copies Next.js writes of each mushaf page's whole payload, the one nothing asks for goes.
// Usage: node pipeline/ayah-redirects.ts   (run by `npm run build` as postbuild)
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { DataManifest } from "../src/lib/ayah-data.ts";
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
const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as DataManifest;
const bytesOf = (files: string[]) => files.reduce((sum, f) => sum + statSync(join(OUT, f)).size, 0);
manifest.coreBytes = bytesOf(manifest.core);
for (const t of manifest.tafsirs) t.bytes = bytesOf(t.files);
// Without the reader's page, which is every riwaya's.
for (const r of manifest.riwayat) r.bytes = bytesOf(r.files.filter((f) => f !== "/riwaya/"));
// Next.js's names for them: __next._tree.txt, __next.page.$d$page.__PAGE__.txt… Not the whole payload
// (index.txt, and its copy _full.txt, deleted below), which the service worker reads out of the HTML, nor the layout's
// (_index.txt), which is the same for all and kept once.
manifest.pagePayloads = readdirSync(join(OUT, "page", "1")).filter((f) => /^__next\..*\.txt$/.test(f) && !/^__next\._(full|index)\.txt$/.test(f));
if (manifest.pagePayloads.length < 2) throw new Error("out/page/1: the payloads of a page turn are not where they were (Next.js changed?)");
const layout = readFileSync(join(OUT, "page", "1", "__next._index.txt"), "utf8");
let pagesBytes = Buffer.byteLength(layout);
for (let p = 1; p <= 604; p++) {
  const dir = join(OUT, "page", String(p));
  for (const f of ["index.html", ...manifest.pagePayloads]) pagesBytes += statSync(join(dir, f)).size;
  if (readFileSync(join(dir, "__next._index.txt"), "utf8") !== layout) throw new Error(`out/page/${p}: its layout is not page 1's, as public/sw.js expects`);
  // As payloadFromPage in public/sw.js reads it.
  let payload = "";
  for (const [, json] of readFileSync(join(dir, "index.html"), "utf8").matchAll(/<script>self\.__next_f\.push\((\[1,.*?\])\)<\/script>/gs)) payload += JSON.parse(json)[1];
  const whole = readFileSync(join(dir, "index.txt"), "utf8");
  if (payload !== whole) throw new Error(`out/page/${p}: its payload is not in its HTML as public/sw.js expects (Next.js changed?)`);
  // Next.js's router asks for index.txt or for the page's parts, never for this copy of index.txt.
  const copy = join(dir, "__next._full.txt");
  if (existsSync(copy)) {
    if (readFileSync(copy, "utf8") !== whole) throw new Error(`out/page/${p}: __next._full.txt is not a copy of index.txt (Next.js changed?)`);
    rmSync(copy);
  }
}
manifest.pagesBytes = pagesBytes;
writeFileSync(manifestPath, JSON.stringify(manifest));
console.log(`manifest: mushaf pages ${(pagesBytes / 1e6).toFixed(1)} MB`);
