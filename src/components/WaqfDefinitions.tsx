import { getWaqfTypes } from "@/lib/db";

/**
 * Emitted once per page: the tooltip text for each pause-mark type (as CSS) and hidden
 * descriptions that marks reference with aria-describedby. This keeps the explanation out of
 * every individual mark, which matters on long surahs with hundreds of marks.
 */
export function WaqfDefinitions() {
  const types = getWaqfTypes();
  const tips = [
    ...types.map((w) => [`waqf-${w.key}`, `${w.name} — ${w.rule}`]),
    ["sajda-mark", "موضع سجدة تلاوة"],
  ];
  const css = tips
    .map(([cls, tip]) => `.${cls}::after{content:${JSON.stringify(tip)}}`)
    .join("\n");
  return (
    <>
      <style>{css}</style>
      <div hidden>
        {types.map((w) => (
          <p key={w.key} id={`waqf-desc-${w.key}`}>
            {w.rule}
          </p>
        ))}
      </div>
    </>
  );
}
