import { Fragment } from "react";
import { QuranWord } from "@/components/AyahText";

/**
 * Quran words, the ones at `diffs` (indexes counted from `start`) marked as the words that differ,
 * the ones outside `from`..`to` (the context around a span) dimmed.
 */
export function MarkedWords({ words, start = 0, from = start, to = start + words.length - 1, diffs }: {
  words: string[];
  start?: number;
  from?: number;
  to?: number;
  diffs: number[];
}) {
  return (
    <span className="quran">
      {words.map((w, k) => {
        const i = start + k;
        const cls = diffs.includes(i) ? "mt-diff" : i < from || i > to ? "text-muted" : undefined;
        return (
          <Fragment key={k}>
            {k > 0 && " "}
            <span className={cls}>
              <QuranWord text={w} />
            </span>
          </Fragment>
        );
      })}
    </span>
  );
}
