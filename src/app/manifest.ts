import type { MetadataRoute } from "next";
import { withBase } from "@/lib/base-path";

export const dynamic = "force-static"; // static export

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "مثاني — علوم القرآن",
    short_name: "مثاني",
    description: "القرآن الكريم مع التفسير وعلامات الوقف وعلوم القرآن لكل آية",
    lang: "ar",
    dir: "rtl",
    id: withBase("/"),
    start_url: withBase("/"),
    scope: withBase("/"),
    display: "standalone",
    background_color: "#fbf8f1",
    theme_color: "#0f6b4f",
    icons: [
      { src: withBase("/icon-192.png"), sizes: "192x192", type: "image/png" },
      { src: withBase("/icon-512.png"), sizes: "512x512", type: "image/png" },
      { src: withBase("/icon-512.png"), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
