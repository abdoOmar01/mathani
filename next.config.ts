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
