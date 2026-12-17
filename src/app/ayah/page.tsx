import type { Metadata } from "next";
import { Suspense } from "react";
import { AyahSkeleton, AyahView } from "@/components/AyahView";

// No title: AyahView renders the ayah's own (a metadata title would replace it after loading).
export const metadata: Metadata = {
  description: "تفسير الآية وأحكام تجويدها وعلامات الوقف فيها وبياناتها",
};

// One static page for every ayah: /ayah/?s=2&a=255. The ayah is read from the URL in the browser
// and its data loaded from /data/ (src/lib/ayah-data.ts), instead of 6236 prerendered pages.
// Old links (/surah/2/255/) are small redirect files written after the build
// (pipeline/ayah-redirects.ts).
export default function AyahPage() {
  return (
    <Suspense fallback={<AyahSkeleton />}>
      <AyahView />
    </Suspense>
  );
}
