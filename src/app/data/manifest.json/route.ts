import { getDataManifest } from "@/lib/db";

export const dynamic = "force-static";

// out/data/manifest.json: every data file, for the offline download (/offline).
export function GET() {
  return Response.json(getDataManifest());
}
