import type { MetadataRoute } from "next";
import { withBase } from "@/lib/base-path";
import { THEME_COLORS } from "@/lib/prefs";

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
    // Installed on Android, this colours the system's navigation bar, under the page, in every theme (a
    // manifest has one colour; the status bar follows the page's own theme-color, see layout.tsx).
    theme_color: THEME_COLORS.dark,
    icons: [
      { src: withBase("/mathani-192.png"), sizes: "192x192", type: "image/png" },
      { src: withBase("/mathani-512.png"), sizes: "512x512", type: "image/png" },
      { src: withBase("/mathani-512.png"), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
