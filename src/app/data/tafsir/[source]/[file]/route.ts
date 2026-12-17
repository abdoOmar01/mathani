import { getDataManifest, getTafsirChunk } from "@/lib/db";

export const dynamic = "force-static";
export const dynamicParams = false;

// out/data/tafsir/<book>/<surah>-<chunk>.json: each passage of a tafsir once (see src/lib/ayah-data.ts).
export function generateStaticParams() {
  return getDataManifest().tafsirs.flatMap((t) =>
    t.files.map((f) => ({ source: t.id, file: f.slice(f.lastIndexOf("/") + 1) })),
  );
}

export async function GET(_: Request, { params }: RouteContext<"/data/tafsir/[source]/[file]">) {
  const { source, file } = await params;
  const [surah, chunk] = file.replace(/\.json$/, "").split("-").map(Number);
  const data = getTafsirChunk(source, surah, chunk);
  if (!data) return new Response("not found", { status: 404 });
  return Response.json(data);
}
