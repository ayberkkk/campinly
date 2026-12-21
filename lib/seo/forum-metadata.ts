import type { Metadata } from "next"

export const FORUM_NAME = "Campinly Forum"
const OG_IMAGE = { url: "/foto/forum-og.jpg", width: 1200, height: 630, alt: "Yıldızların altında ışığı yanan bir çadır ve Campinly Forum yazısı" }

/**
 * Forum sayfalarının başlık, açıklama, canonical ve paylaşım kartı. Next.js üst segmentteki `openGraph`'ı
 * birleştirmez, tümüyle değiştirir; bu yüzden site adı, dil ve görsel burada her sayfa için yeniden verilir.
 */
export function forumMetadata(p: {
  title: string
  description: string
  path: string
  /** Başlık şablonunu atlar (forum ana sayfası). */
  absolute?: boolean
  article?: { publishedTime: string; modifiedTime?: string; section: string }
  noindex?: boolean
  /** <meta name="keywords"> (lib/seo/keywords.ts). */
  keywords?: string[]
  /** Paylaşım görseli (konunun ilk fotoğrafı); yoksa forumun genel görseli. */
  image?: { url: string; width: number; height: number; alt: string }
}): Metadata {
  const image = p.image ?? OG_IMAGE
  const card = { title: p.absolute ? p.title : `${p.title} | ${FORUM_NAME}`, description: p.description }
  const shared = { ...card, url: p.path, siteName: FORUM_NAME, locale: "tr_TR", images: [image] }
  return {
    title: p.absolute ? { absolute: p.title } : p.title,
    description: p.description,
    ...(p.keywords?.length ? { keywords: p.keywords } : {}),
    alternates: { canonical: p.path },
    openGraph: p.article ? { type: "article", ...shared, ...p.article } : { type: "website", ...shared },
    twitter: { card: "summary_large_image", ...card, images: [image] },
    ...(p.noindex ? { robots: { index: false, follow: true } } : {}),
  }
}
