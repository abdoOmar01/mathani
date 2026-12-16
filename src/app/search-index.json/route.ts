import { getSearchIndex } from "@/lib/db";

export const dynamic = "force-static";

// Prerendered at build time (out/search-index.json); fetched once by the search page (and cached offline by the service worker).
export function GET() {
  return Response.json(getSearchIndex());
}
