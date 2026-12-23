import { execFileSync } from "node:child_process";
import type { NextConfig } from "next";

// The whole site is prerendered at build time (no server, no runtime database), so it is exported
// as static files in out/ that any static host can serve: GitHub Pages, Vercel, Netlify…
// NEXT_PUBLIC_BASE_PATH is the sub-path the site lives under, e.g. "/quran" for a GitHub Pages
// project site at https://<user>.github.io/quran/ (empty for a custom domain or Vercel).
const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.replace(/\/$/, "") ?? "";

/**
 * The commit being built. The site is built again every few days for the tafsirs, from the same code:
 * under Next.js's own ID, a new one each time, the browser would refuse the pages saved from the last
 * build (public/sw.js) and load each anew instead of turning to it. Null (Next.js's own) outside git,
 * or with changes that are not committed.
 */
function commit() {
  const sha = process.env.GITHUB_SHA ?? process.env.VERCEL_GIT_COMMIT_SHA;
  if (sha) return sha;
  const git = (...args: string[]) => execFileSync("git", args, { cwd: import.meta.dirname, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  try {
    return git("status", "--porcelain") ? null : git("rev-parse", "HEAD");
  } catch {
    return null;
  }
}

const nextConfig: NextConfig = {
  generateBuildId: commit,
  output: "export",
  trailingSlash: true, // /page/3/ → page/3/index.html, which every static host resolves
  basePath,
  experimental: {
    // How long the browser keeps a page it has preloaded, in memory (seconds). The default, 5 minutes,
    // is less than a reader may take over two mushaf pages: the next one was then downloaded again as it
    // was turned to (PageTurn). The pages never change within a build, and hold no tafsir.
    staleTimes: { static: 24 * 60 * 60 },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
