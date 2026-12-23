import { getRiwayaData, getRiwayaIndex, getRiwayaNav, getReaderRiwayat } from "@/lib/db";

export const dynamic = "force-static";
export const dynamicParams = false;

// For every riwaya of the reader other than Hafs (see src/lib/ayah-data.ts):
// - out/data/riwaya/<riwaya>/<n>.json, for every surah: the surah as that riwaya writes it, Hafs ayah
//   by Hafs ayah (the ayah page's box);
// - out/data/riwaya/<riwaya>/nav.json: where its surahs and divisions start in its own mushaf;
// - out/data/riwaya/<riwaya>/index.json: where each Hafs ayah is in it.
// Its pages are in page/<n>.json (page/[file]/route.ts).
export function generateStaticParams() {
  return getReaderRiwayat().flatMap((r) => [
    ...Array.from({ length: 114 }, (_, i) => ({ riwaya: r.key, file: `${i + 1}.json` })),
    { riwaya: r.key, file: "nav.json" },
    { riwaya: r.key, file: "index.json" },
  ]);
}

export async function GET(_: Request, { params }: RouteContext<"/data/riwaya/[riwaya]/[file]">) {
  const { riwaya, file } = await params;
  if (file === "nav.json") return Response.json(getRiwayaNav(riwaya));
  if (file === "index.json") return Response.json(getRiwayaIndex(riwaya));
  return Response.json(getRiwayaData(riwaya, Number(file.replace(/\.json$/, ""))));
}
