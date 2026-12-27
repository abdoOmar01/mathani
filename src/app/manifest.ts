import type { MetadataRoute } from "next";
import { withBase } from "@/lib/base-path";

export const dynamic = "force-static"; // static export

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "مثاني",
    short_name: "مثاني",
    description: "القرآن الكريم مع التفسير وعلامات الوقف وعلوم القرآن لكل آية",
    lang: "ar",
    dir: "rtl",
    id: withBase("/"),
    start_url: withBase("/"),
    scope: withBase("/"),
    display: "standalone",
    background_color: "#fbf8f1",
    // No theme_color: installed on Android, it colours the system's navigation bar, under the page, and a
    // manifest has one colour for every theme. Without it that bar is light or dark as the phone is. (The
    // status bar follows the page's own theme-color, see layout.tsx.)
    icons: [
      { src: withBase("/mathani-192.png"), sizes: "192x192", type: "image/png" },
      { src: withBase("/mathani-512.png"), sizes: "512x512", type: "image/png" },
      { src: withBase("/mathani-512.png"), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
