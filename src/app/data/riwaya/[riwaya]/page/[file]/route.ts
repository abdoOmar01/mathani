import { getRiwayaPage, getReaderRiwayat } from "@/lib/db";

export const dynamic = "force-static";
export const dynamicParams = false;

// out/data/riwaya/<riwaya>/page/<n>.json: the 604 pages of each riwaya's own printed mushaf, line by
// line (RiwayaPage in src/lib/ayah-data.ts), read by the riwaya reader (/riwaya/?r=warsh&p=50).
export function generateStaticParams() {
  return getReaderRiwayat().flatMap((r) => Array.from({ length: 604 }, (_, i) => ({ riwaya: r.key, file: `${i + 1}.json` })));
}

export async function GET(_: Request, { params }: RouteContext<"/data/riwaya/[riwaya]/page/[file]">) {
  const { riwaya, file } = await params;
  return Response.json(getRiwayaPage(riwaya, Number(file.replace(/\.json$/, ""))));
}
