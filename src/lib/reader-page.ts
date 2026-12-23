// The mushaf page on screen, for the recitation's bar: it plays from the page's top. Each reader page
// says what it is (<ReaderPlace>); null anywhere else.
import { ayahAnchor } from "./quran-text.ts";
import { comparePlaces, type Place } from "./reciters.ts";

export interface ReaderPage {
  page: number;
  /** Its first and last ayahs, in the riwaya's own count (the first may have begun on the page before). */
  first: Place;
  last: Place;
  /** The name of the surah whose beginning is the page's top. */
  opens?: string;
}

let current: ReaderPage | null = null;
const listeners = new Set<() => void>();
export const getReaderPage = () => current;
export function subscribeReaderPage(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
export function setReaderPage(page: ReaderPage | null) {
  current = page;
  listeners.forEach((fn) => fn());
}

/** The ayah a place is shown at: the basmala before a surah (0) goes with its first. */
export const shownAt = (p: Place): Place => ({ ...p, ayah: p.ayah || 1 });
export const placeAnchor = (p: Place) => ayahAnchor(p.surah, p.ayah || 1);

export const pageHolds = ({ first, last }: ReaderPage, place: Place) =>
  place.riwaya === first.riwaya && comparePlaces(shownAt(place), shownAt(first)) >= 0 && comparePlaces(shownAt(place), last) <= 0;
