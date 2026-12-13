import { getSearchIndex } from "@/lib/db";

// Prerendered at build time; fetched once by the search page (and cached offline by the service worker).
export function GET() {
  return Response.json(getSearchIndex());
}
