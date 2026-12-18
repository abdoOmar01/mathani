import { getNuzulData, getNuzulSurahs } from "@/lib/db";

export const dynamic = "force-static";
export const dynamicParams = false;

// out/data/nuzul/<n>.json, for each surah with أسباب النزول or الناسخ والمنسوخ entries (see src/lib/ayah-data.ts).
export function generateStaticParams() {
  return getNuzulSurahs().map((s) => ({ file: `${s}.json` }));
}

export async function GET(_: Request, { params }: RouteContext<"/data/nuzul/[file]">) {
  const { file } = await params;
  return Response.json(getNuzulData(Number(file.replace(/\.json$/, ""))));
}
