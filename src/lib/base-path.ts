// The sub-path the site is served under (next.config.ts basePath), e.g. "/quran" on a GitHub Pages
// project site. next/link and the router add it themselves; plain URLs (fetch, service worker,
// manifest, share links) go through withBase().
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH?.replace(/\/$/, "") ?? "";
export const withBase = (path: string) => `${BASE_PATH}${path}`;
