import type { NextConfig } from "next";

// The whole site is prerendered at build time (no server, no runtime database), so it is exported
// as static files in out/ that any static host can serve: GitHub Pages, Vercel, Netlify…
// NEXT_PUBLIC_BASE_PATH is the sub-path the site lives under, e.g. "/quran" for a GitHub Pages
// project site at https://<user>.github.io/quran/ (empty for a custom domain or Vercel).
const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.replace(/\/$/, "") ?? "";

const nextConfig: NextConfig = {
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
