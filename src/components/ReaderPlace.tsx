"use client";

import { useLayoutEffect } from "react";
import { setReaderPage } from "@/lib/reader-page";

interface Props {
  riwaya: string;
  page: number;
  /** The page's first and last ayahs, in the riwaya's own count: [surah, ayah]. */
  first: [surah: number, ayah: number];
  last: [surah: number, ayah: number];
}

/** Tells the recitation's bar which mushaf page is on screen (src/lib/reader-page.ts). */
export function ReaderPlace({ riwaya, page, first: [s1, a1], last: [s2, a2] }: Props) {
  useLayoutEffect(() => {
    setReaderPage({ page, first: { riwaya, surah: s1, ayah: a1 }, last: { riwaya, surah: s2, ayah: a2 } });
    return () => setReaderPage(null);
  }, [riwaya, page, s1, a1, s2, a2]);
  return null;
}
