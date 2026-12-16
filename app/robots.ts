import type { MetadataRoute } from "next"

/**
 * NEXT_PUBLIC_SITE_URL https:// ile başlamıyorsa (yerel/önizleme) her şey kapalı, sitemap yok.
 * NEXT_PUBLIC_* derleme anında gömülür: üretim imajı gerçek https adresiyle derlenmeli.
 */
export default function robots(): MetadataRoute.Robots {
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "")
  if (!site.startsWith("https://")) return { rules: { userAgent: "*", disallow: "/" } }
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/api",
        "/hesap",
        "/bildirimler",
        "/giris",
        "/kayit",
        "/sifremi-unuttum",
        "/sifre-sifirla",
        "/dogrulama-bekleniyor",
        "/kamp-oner",
        "/kamp/*/yorum",
        "/kamp/*/fotograf",
        "/kamp/*/bilgi",
        "/kamp/*/isletme",
        "/forum/yeni",
        "/forum/ara",
      ],
    },
    sitemap: `${site}/sitemap.xml`,
  }
}
