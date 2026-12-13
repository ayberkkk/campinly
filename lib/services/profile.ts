import "server-only"
import { cacheLife, cacheTag } from "next/cache"
import type { LandingData } from "@/components/landing/data"
import { pos, VB } from "@/components/landing/data"
import { avatarUrl } from "@/lib/ui/avatar"
import { prisma } from "@/lib/db"
import { Prisma } from "@/lib/generated/prisma/client"
import { listUserBadges, type UserBadgeItem } from "@/lib/services/badges"
import { getUserContributionCounts, type UserContributionCounts } from "@/lib/services/campsites"
import { campTitle } from "@/lib/ui/display-name"

/**
 * Herkese açık profil (aşama e). KVKK: e-posta, rol, durum, tercih alanları ASLA döndürülmez.
 * Kişiye özel hiçbir şey yok (önbelleğe girer): `"use cache"` + `cacheTag("user:<id>")`.
 * Profil/yorum/konu/rozet/kamp yaptım değiştiren eylemler `updateTag(userTag(id))` çağırmalıdır.
 * Üyenin durumu değişince (askı, silme, geri alma) ayrıca: `updateTag(userTag(id))`, `forgetProfileGate(username)`
 * (lib/profile-gate.ts) ve `updateTag("user:name:<username>")` (önbellekteki "bulunamadı" sonucu) çağrılmalıdır.
 * Görünen ad değişimi forum/yorum önbelleklerindeki yazar adlarına hemen yansımaz (kabul edilen bayatlık, dakikalar).
 */

export const userTag = (userId: string) => `user:${userId}`
export const USERNAME_RE = /^[a-z0-9_]{3,20}$/

export type VisitedMap = Pick<LandingData, "total" | "free" | "caravans" | "bands" | "freePath" | "featured">

export type PublicProfile = {
  id: string
  username: string
  displayName: string
  /** Yüklenmiş avatar ya da Google görseli; yoksa null (baş harf göster). */
  image: string | null
  /** ISO; "Katılım" tarihi. */
  joinedAt: string
  bio: string
  equipment: ("TENT" | "CARAVAN" | "MOTORHOME" | "ROOFTOP_TENT" | "CAR")[]
  counts: UserContributionCounts
  /** Yalnızca kazanılanlar. */
  badges: UserBadgeItem[]
  /** "Gittiğim kamplar" nokta haritası verisi (yalnızca PUBLISHED kamplar). HeroMap için: {...map, provinceCount: 0, topProvinces: [], outline: (await getLandingData()).outline}. */
  map: VisitedMap
  recentReviews: { id: string; campsite: { slug: string; name: string }; overall: number; excerpt: string; createdAt: string }[]
  recentTopics: { id: string; title: string; slug: string; categorySlug: string; categoryName: string; replyCount: number; createdAt: string }[]
  /** Hiç katkısı yok: sayfa noindex olmalı. */
  empty: boolean
}

const BANDS = 10
const EXCERPT = 200

function excerptOf(text: string): string {
  const t = text.replace(/\s+/g, " ").trim()
  return t.length > EXCERPT ? `${t.slice(0, EXCERPT).trimEnd()}…` : t
}

/** "Burada kamp yaptım" noktaları. Hesap sayfası önbelleksiz çağırır: kişi işaretlediğini hemen görsün. */
export async function loadVisitedMap(userId: string): Promise<VisitedMap> {
  const rows = await prisma.$queryRaw<{ slug: string; name: string; kind: "CAMP_SITE" | "CARAVAN_SITE"; fee: "FREE" | "PAID" | "UNKNOWN"; lat: number; lng: number; district: string | null; province: string | null }[]>(
    Prisma.sql`SELECT c."slug", c."name", c."kind"::text AS "kind", c."fee"::text AS "fee",
        ST_Y(c."location"::geometry) AS lat, ST_X(c."location"::geometry) AS lng, d."name" AS district, p."name" AS province
      FROM "CampsiteStay" m
      JOIN "Campsite" c ON c."id" = m."campsiteId"
      LEFT JOIN "Province" p ON p."id" = c."provinceId"
      LEFT JOIN "District" d ON d."id" = c."districtId"
      WHERE m."userId" = ${userId} AND c."status" = 'PUBLISHED' AND c."location" IS NOT NULL
      ORDER BY m."createdAt" DESC, c."id" ASC
      LIMIT 500`,
  )
  const bands: string[][] = Array.from({ length: BANDS }, () => [])
  const freeD: string[] = []
  const featured: VisitedMap["featured"] = []
  let free = 0
  let caravans = 0
  for (const r of rows) {
    const { x, y } = pos(r.lng, r.lat)
    if (x < 0 || x > VB.w || y < 0 || y > VB.h) continue // Türkiye kutusu dışı çizilmez
    const d = `M${x.toFixed(1)} ${y.toFixed(1)}h0`
    bands[Math.min(BANDS - 1, Math.floor((x / VB.w) * BANDS))].push(d)
    if (r.fee === "FREE") {
      free++
      freeD.push(d)
    }
    if (r.kind === "CARAVAN_SITE") caravans++
    // Etiketli en çok 3 (en yeni ziyaretler); kenardaki etiket kırpılır
    if (featured.length < 3 && x >= 70 && x <= 930) {
      const title = campTitle({ name: r.name, kind: r.kind, district: r.district ? { name: r.district } : null, province: r.province ? { name: r.province } : null }).title
      featured.push({ slug: r.slug, title, place: r.province ?? "", x, y, kind: r.kind, fee: r.fee })
    }
  }
  return { total: rows.length, free, caravans, bands: bands.map((b) => b.join("")), freePath: freeD.join(""), featured }
}

/** Önbelleksiz yükleyici (testler için). ACTIVE olmayan / silinmiş / bilinmeyen: null. */
export async function loadPublicProfile(username: string): Promise<PublicProfile | null> {
  const u = await prisma.user.findFirst({
    where: { username: username.toLowerCase(), status: "ACTIVE", deletedAt: null },
    select: { id: true, username: true, displayName: true, image: true, avatarKey: true, createdAt: true, bio: true, equipment: true },
  })
  if (!u) return null
  const [counts, badges, map, reviews, topics] = await Promise.all([
    getUserContributionCounts(u.id),
    listUserBadges(u.id),
    loadVisitedMap(u.id),
    prisma.review.findMany({
      where: { authorId: u.id, status: "PUBLISHED", campsite: { status: "PUBLISHED" } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 5,
      select: { id: true, overall: true, body: true, createdAt: true, campsite: { select: { slug: true, name: true } } },
    }),
    prisma.forumTopic.findMany({
      where: { authorId: u.id, status: "PUBLISHED" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 5,
      select: { id: true, title: true, slug: true, postCount: true, createdAt: true, category: { select: { slug: true, name: true } } },
    }),
  ])
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    image: avatarUrl(u),
    joinedAt: u.createdAt.toISOString(),
    bio: u.bio,
    equipment: u.equipment,
    counts,
    badges,
    map,
    recentReviews: reviews.map((r) => ({ id: r.id, campsite: r.campsite, overall: r.overall, excerpt: excerptOf(r.body), createdAt: r.createdAt.toISOString() })),
    recentTopics: topics.map((t) => ({ id: t.id, title: t.title, slug: t.slug, categorySlug: t.category.slug, categoryName: t.category.name, replyCount: Math.max(t.postCount - 1, 0), createdAt: t.createdAt.toISOString() })),
    empty: counts.reviews + counts.photos + counts.topics + counts.posts + counts.stayed === 0,
  }
}

/**
 * Önbellekli. Bulunursa `user:<id>` etiketli; bulunamazsa (404) kısa ömürlü ve `user:name:<username>` etiketli.
 * Çağıran küçük harfli, USERNAME_RE'ye uyan ad vermeli (proxy 308/404 kapısı sağlar); null => notFound().
 */
export async function getPublicProfile(username: string): Promise<PublicProfile | null> {
  "use cache"
  const profile = await loadPublicProfile(username)
  if (profile) cacheLife("minutes")
  else cacheLife("seconds")
  cacheTag(profile ? userTag(profile.id) : `user:name:${username.toLowerCase()}`)
  return profile
}
