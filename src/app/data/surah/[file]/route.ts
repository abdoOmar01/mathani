import { getSurahData } from "@/lib/db";

export const dynamic = "force-static";
export const dynamicParams = false;

// out/data/surah/<n>.json, one per surah (see src/lib/ayah-data.ts).
export function generateStaticParams() {
  return Array.from({ length: 114 }, (_, i) => ({ file: `${i + 1}.json` }));
}

export async function GET(_: Request, { params }: RouteContext<"/data/surah/[file]">) {
  const { file } = await params;
  return Response.json(getSurahData(Number(file.replace(/\.json$/, ""))));
}
