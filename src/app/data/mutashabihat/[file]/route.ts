import { getMutashabihData } from "@/lib/db";

export const dynamic = "force-static";
export const dynamicParams = false;

// out/data/mutashabihat/<n>.json, for every surah (see src/lib/ayah-data.ts): المتشابه اللفظي of its
// ayahs, and al-Karmani's notes on it.
export function generateStaticParams() {
  return Array.from({ length: 114 }, (_, i) => ({ file: `${i + 1}.json` }));
}

export async function GET(_: Request, { params }: RouteContext<"/data/mutashabihat/[file]">) {
  const { file } = await params;
  return Response.json(getMutashabihData(Number(file.replace(/\.json$/, ""))));
}
