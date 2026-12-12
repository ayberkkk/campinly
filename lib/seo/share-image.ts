/**
 * Varsayılan paylaşım görseli (app/opengraph-image.jpg). Sayfa kendi `openGraph` alanını yazınca Next.js üst segmentin
 * görselini devralmaz; kendi görseli olmayan sayfalar bunu açıkça vermeli.
 */
export const SHARE_IMAGE = { url: "/opengraph-image.jpg", width: 1200, height: 630, alt: "Campinly: Türkiye kamp rehberi ve topluluğu" }
