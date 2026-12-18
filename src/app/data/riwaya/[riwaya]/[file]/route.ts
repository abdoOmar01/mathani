import { getRiwayaData, getRiwayat } from "@/lib/db";

export const dynamic = "force-static";
export const dynamicParams = false;

// out/data/riwaya/<riwaya>/<n>.json, for every riwaya other than Hafs and every surah (see
// src/lib/ayah-data.ts): the surah as that riwaya writes it, Hafs ayah by Hafs ayah.
export function generateStaticParams() {
  return getRiwayat().flatMap((r) => Array.from({ length: 114 }, (_, i) => ({ riwaya: r.key, file: `${i + 1}.json` })));
}

export async function GET(_: Request, { params }: RouteContext<"/data/riwaya/[riwaya]/[file]">) {
  const { riwaya, file } = await params;
  return Response.json(getRiwayaData(riwaya, Number(file.replace(/\.json$/, ""))));
}
