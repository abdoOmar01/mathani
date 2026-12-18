import { getQiraatData } from "@/lib/db";

export const dynamic = "force-static";
export const dynamicParams = false;

// out/data/qiraat/<n>.json, for every surah (see src/lib/ayah-data.ts): its qira'at items and the
// quarter notes that touch it. التين has no item, but the notes of its quarter.
export function generateStaticParams() {
  return Array.from({ length: 114 }, (_, i) => ({ file: `${i + 1}.json` }));
}

export async function GET(_: Request, { params }: RouteContext<"/data/qiraat/[file]">) {
  const { file } = await params;
  return Response.json(getQiraatData(Number(file.replace(/\.json$/, ""))));
}
