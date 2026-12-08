import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Campinly",
    short_name: "Campinly",
    description: "Türkiye kamp rehberi ve topluluğu",
    lang: "tr",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f7ef",
    theme_color: "#f5f7ef",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  }
}
