import { getWaqfData } from "@/lib/db";

export const dynamic = "force-static";
export const dynamicParams = false;

// out/data/waqf/<n>.json: al-Ashmuni's rulings on where to stop in each surah (see src/lib/ayah-data.ts).
export function generateStaticParams() {
  return Array.from({ length: 114 }, (_, i) => ({ file: `${i + 1}.json` }));
}

export async function GET(_: Request, { params }: RouteContext<"/data/waqf/[file]">) {
  const { file } = await params;
  return Response.json(getWaqfData(Number(file.replace(/\.json$/, ""))));
}
