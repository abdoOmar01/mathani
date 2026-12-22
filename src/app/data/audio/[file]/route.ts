import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { RECORDINGS } from "@/lib/reciters";

export const dynamic = "force-static";
export const dynamicParams = false;

// out/data/audio/<recording>.json: when each ayah starts in a recording that is one file per surah
// (RecitationTimes in src/lib/reciters.ts; written by pipeline/recitations.ts).
export function generateStaticParams() {
  return RECORDINGS.filter((r) => r.kind === "surah").map((r) => ({ file: `${r.id}.json` }));
}

export async function GET(_: Request, { params }: RouteContext<"/data/audio/[file]">) {
  const { file } = await params;
  return Response.json(JSON.parse(await readFile(join(process.cwd(), "pipeline/sources/recitations", file), "utf8")));
}
