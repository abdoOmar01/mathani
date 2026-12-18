import type { GharibPopupData } from "@/lib/gharib";

/**
 * The meanings of the غريب words on a page, once (not on every word): a hidden element whose
 * data-gharib holds the JSON GharibPopup reads when a word is tapped.
 */
export function GharibData({ data }: { data: GharibPopupData }) {
  if (!Object.keys(data).length) return null;
  return <span hidden data-gharib={JSON.stringify(data)} />;
}
