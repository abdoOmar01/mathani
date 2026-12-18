// Books read from al-Maktaba al-Shamela (https://shamela.ws): the page fetch with its cache, and
// the text of a page. Used only by the scripts that refresh the committed files in
// pipeline/sources/ (pipeline/asseraj.ts, pipeline/sahih-musnad.ts, pipeline/nawasikh.ts); the site
// build reads those files and never contacts Shamela.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RAW_DIR } from "./common.ts";

export const shamelaPageUrl = (book: number, page: number) => `https://shamela.ws/book/${book}/${page}`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * A page of a book as Shamela serves it, cached in data/raw/shamela-<book>/<page>.html. A missing
 * page is fetched (one request a second, retried on 429 and server errors); `force` fetches again.
 */
export async function shamelaPage(book: number, page: number, force = false): Promise<string> {
  const dir = join(RAW_DIR, `shamela-${book}`);
  const file = join(dir, `${page}.html`);
  if (!force && existsSync(file)) return readFileSync(file, "utf8");
  mkdirSync(dir, { recursive: true });
  const url = shamelaPageUrl(book, page);
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": "mathani-pipeline" } });
    if (res.ok) {
      const html = await res.text();
      writeFileSync(file, html);
      await sleep(1000);
      return html;
    }
    if (attempt >= 4 || (res.status !== 429 && res.status < 500)) throw new Error(`HTTP ${res.status} for ${url}`);
    await sleep(3000 * attempt);
  }
}

// ---------- the text of a page ----------

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
/** A number written in Arabic-Indic or ASCII digits. */
export const toInt = (s: string) => Number(s.replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d))));

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export const unescape = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTITIES[e.toLowerCase()] ?? m),
  );

/** The page's text (div.nass) as HTML, without the copy-paragraph buttons. */
function nass(html: string): string {
  const start = html.indexOf('<div class="nass');
  if (start < 0) return "";
  const loader = html.indexOf('id="appended_pages"', start);
  const end = loader < 0 ? html.length : html.lastIndexOf("<", loader);
  return html.slice(start, end).replace(/<a href="#p\d+"[^>]*>[\s\S]*?<\/a>/g, "");
}

const toLines = (html: string) =>
  html
    .split(/<\/p>|<br\s*\/?>|<hr[^>]*>/)
    .map((l) => unescape(l.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim())
    .filter(Boolean);

/** The lines of a page's text (div.nass), tags removed, in order, its footnotes included. */
export const pageLines = (html: string): string[] => toLines(nass(html));

/** The page number printed in the book (data-page-num), or the Shamela page number if none. */
export function printedPage(html: string, fallback: number): number {
  const m = /<div class="nass[^"]*"[^>]*data-page-num="(\d+)"/.exec(html);
  return m ? Number(m[1]) : fallback;
}

/**
 * A page's text split into its lines and its footnotes: Shamela puts the footnotes last, after a
 * rule, as `<p class="hamesh">` paragraphs (one note per line within them).
 */
export function pageParts(html: string): { lines: string[]; notes: string[] } {
  const text = nass(html);
  const at = text.search(/<p class="hamesh"/);
  if (at < 0) return { lines: toLines(text), notes: [] };
  return { lines: toLines(text.slice(0, at)), notes: toLines(text.slice(at)) };
}
