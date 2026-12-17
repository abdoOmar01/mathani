import { getNavIndex } from "@/lib/db";

export const dynamic = "force-static";

// Prerendered at build time (out/nav-index.json, ~10 KB); fetched by the navigation sidebar when it
// is first opened, and cached offline by the service worker.
export function GET() {
  return Response.json(getNavIndex());
}
