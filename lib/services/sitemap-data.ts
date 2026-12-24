import "server-only"
import { blogTopic } from "@/lib/content/blog"
import { prisma } from "@/lib/db"
import { Prisma } from "@/lib/generated/prisma/client"
import { CAMP_DESCRIPTION_MIN } from "@/lib/seo/camp-index"
import { absoluteUrl } from "@/lib/seo/jsonld"
import { junkFlag } from "@/lib/services/campsites"
import { loadIndexablePlaces } from "@/lib/services/places"

/** Tek sitemap dosyası için sınırlar (protokol: 50.000 URL). */
export const CAMP_LIMIT = 40_000
export const TOPIC_LIMIT = 5_000
export const POST_LIMIT = 4_000

export const STATIC_PATHS = [
  "/",
  "/harita",
  "/kamp-alanlari",
  "/rota",
  "/hakkimizda",
  "/yasal/aydinlatma-metni",
  "/yasal/acik-riza",
  "/yasal/kullanim-sartlari",
  "/yasal/veri-kaynaklari",
]

export type SitemapEntry = { url: string; lastModified?: Date }

export const staticSitemapEntries = (): SitemapEntry[] => STATIC_PATHS.map((p) => ({ url: absoluteUrl(p) }))

/** lib/seo/camp-index.ts `isCampIndexable`'ın SQL aynası: noindex sayfa site haritasına girmesin. */
const indexableCamp = Prisma.sql`(
  NOT ${junkFlag()}
  OR c."ratingCount" > 0 OR c."reviewCount" > 0
  OR EXISTS (SELECT 1 FROM "Photo" p WHERE p."status" = 'PUBLISHED' AND (p."campsiteId" = c."id" OR p."id" = c."coverPhotoId"))
  OR length(btrim(coalesce(c."description", ''), E' \\n\\r\\t')) >= ${CAMP_DESCRIPTION_MIN})`

/**
 * Önbelleksiz yükleyici (hata fırlatır). Yalnızca PUBLISHED, konumlu ve dizine açık kamp ile PUBLISHED konu girer.
 * Üye profilleri (/u/*) bilerek yok: herkese açık sayfalardır ama site haritasına konmaz.
 */
export async function loadSitemapEntries(): Promise<SitemapEntry[]> {
  const [places, camps, categories, topics, posts] = await Promise.all([
    loadIndexablePlaces(),
    prisma.$queryRaw<{ slug: string; updatedAt: Date }[]>`
      SELECT c."slug", c."updatedAt" FROM "Campsite" c
      WHERE c."status" = 'PUBLISHED' AND c."location" IS NOT NULL AND ${indexableCamp}
      ORDER BY c."updatedAt" DESC, c."id" LIMIT ${CAMP_LIMIT}`,
    // Yalnızca yayındaki konusu olan kategoriler (boş kategori ince içeriktir); lastmod = son konu etkinliği.
    prisma.forumCategory.findMany({
      select: { slug: true, topics: { where: { status: "PUBLISHED" }, orderBy: { lastPostAt: "desc" }, take: 1, select: { lastPostAt: true } } },
      orderBy: { slug: "asc" },
    }),
    prisma.forumTopic.findMany({
      where: { status: "PUBLISHED" },
      select: { slug: true, lastPostAt: true, category: { select: { slug: true } } },
      orderBy: { lastPostAt: "desc" },
      take: TOPIC_LIMIT,
    }),
    prisma.blogPost.findMany({ where: { status: "PUBLISHED" }, orderBy: { publishedAt: "desc" }, take: POST_LIMIT, select: { slug: true, topic: true, publishedAt: true, revisedAt: true } }),
  ])
  return [
    ...staticSitemapEntries(),
    // Blog listesi ve konu sayfaları yalnızca yazısı varken girer (boşken noindex / 404).
    ...(posts.length ? [{ url: absoluteUrl("/blog") }] : []),
    ...[...new Set(posts.map((p) => p.topic))].filter((t) => blogTopic(t)).map((t) => ({ url: absoluteUrl(`/blog/konu/${t}`) })),
    ...posts.map((p) => ({ url: absoluteUrl(`/blog/${p.slug}`), lastModified: p.revisedAt ?? p.publishedAt ?? undefined })),
    ...places.provinces.map((il) => ({ url: absoluteUrl(`/kamp-alanlari/${il}`) })),
    ...places.districts.map((d) => ({ url: absoluteUrl(`/kamp-alanlari/${d.il}/${d.ilce}`) })),
    ...camps.map((c) => ({ url: absoluteUrl(`/kamp/${c.slug}`), lastModified: c.updatedAt })),
    // Forum girişi de konusu yokken noindex (app/forum/page.tsx)
    ...(topics.length ? [{ url: absoluteUrl("/forum"), lastModified: topics[0].lastPostAt }] : []),
    ...categories.filter((c) => c.topics.length > 0).map((c) => ({ url: absoluteUrl(`/forum/${c.slug}`), lastModified: c.topics[0].lastPostAt })),
    ...topics.map((t) => ({ url: absoluteUrl(`/forum/${t.category.slug}/${t.slug}`), lastModified: t.lastPostAt })),
  ]
}
