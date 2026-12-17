import { getDataMeta } from "@/lib/db";

export const dynamic = "force-static";

// out/data/meta.json: surahs, tafsir books, waqf types and tajweed rules (see src/lib/ayah-data.ts).
export function GET() {
  return Response.json(getDataMeta());
}
