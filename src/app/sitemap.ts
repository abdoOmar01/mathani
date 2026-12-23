import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-url";

export const dynamic = "force-static"; // static export

const PAGES = 604;

// The main pages and the 604 mushaf pages. Ayah pages are one page read from its query string
// (/ayah/?s=2&a=255), and /surah and /juz only redirect, so they are left out.
export default function sitemap(): MetadataRoute.Sitemap {
  const main = ["/", "/search/", "/tajweed/", "/qiraat/", "/mutashabihat/", "/riwaya/", "/about/", "/offline/", "/bookmarks/", "/khatma/", "/privacy/"];
  const pages = Array.from({ length: PAGES }, (_, i) => `/page/${i + 1}/`);
  return [...main, ...pages].map((path) => ({ url: `${SITE_URL}${path}` }));
}
