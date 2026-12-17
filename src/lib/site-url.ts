// The site's public address, sub-path included and without a trailing slash: link previews
// (Open Graph), robots.txt and sitemap.xml need absolute URLs. Set NEXT_PUBLIC_SITE_URL for another
// host or a custom domain (deploy-pages.yml sets it for GitHub Pages).
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://quran-pearl-sigma.vercel.app").replace(/\/+$/, "");
