import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { RECORDINGS } from "@/lib/reciters";

export const dynamic = "force-static";
export const dynamicParams = false;

// out/data/audio/words/<recording>/<n>.json: when each word of a surah is recited, for the recordings
// whose words are timed (WordTimes in src/lib/reciters.ts; written by pipeline/recitation-words.ts).
export function generateStaticParams() {
  return RECORDINGS.filter((r) => r.words).flatMap((r) => Array.from({ length: 114 }, (_, i) => ({ id: r.id, file: `${i + 1}.json` })));
}

// Read once per recording, not for each of its surahs.
const files = new Map<string, Promise<unknown[]>>();
const surahsOf = (id: string) => {
  if (!files.has(id)) files.set(id, readFile(join(process.cwd(), "pipeline/sources/recitations/words", `${id}.json`), "utf8").then(JSON.parse));
  return files.get(id)!;
};

export async function GET(_: Request, { params }: RouteContext<"/data/audio/words/[id]/[file]">) {
  const { id, file } = await params;
  return Response.json((await surahsOf(id))[Number(file.replace(/\.json$/, "")) - 1]);
}
