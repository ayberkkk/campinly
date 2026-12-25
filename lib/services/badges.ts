import "server-only"
import { prisma } from "@/lib/db"
import { getUserContributionCounts, type UserContributionCounts } from "@/lib/services/campsites"

/**
 * Rozetler (aşama e). Tanımlar migration'da da (`20261209130000_badge_definitions`) upsert edilir; ikisi aynı kalmalı.
 * `icon` lucide ikon adıdır (kebab-case).
 */
export const BADGES = [
  { code: "FIRST_REVIEW", name: "İlk yorum", description: "Bir kamp alanı için ilk yorumunu yazdın.", icon: "message-square" },
  { code: "REVIEWER", name: "Yorumcu", description: "10 kamp alanı hakkında yorum yazdın.", icon: "messages-square" },
  { code: "PHOTOGRAPHER", name: "Fotoğrafçı", description: "5 fotoğrafın onaylandı ve yayında.", icon: "camera" },
  { code: "FIRST_STAY", name: "İlk kamp", description: "İlk kamp yaptığın yeri işaretledin.", icon: "tent" },
  { code: "TEN_STAYS", name: "Gezgin", description: "10 farklı yerde kamp yaptığını işaretledin.", icon: "map" },
  { code: "FORUM_STARTER", name: "Konu açan", description: "Forumda ilk konunu açtın.", icon: "message-circle-plus" },
  { code: "FORUM_REGULAR", name: "Forum müdavimi", description: "Forumda 25 ileti yazdın.", icon: "users" },
] as const

export type BadgeCode = (typeof BADGES)[number]["code"]
export type BadgeDef = { code: BadgeCode; name: string; description: string; icon: string }
export type UserBadgeItem = BadgeDef & { awardedAt: string }

/** Rozet kuralları: sayaçlardan kazanılan kodlar. Yayındaki ileti = açılış iletileri (konular) + yanıtlar. */
export function earnedCodes(c: Pick<UserContributionCounts, "reviews" | "photos" | "topics" | "posts" | "stayed">): BadgeCode[] {
  const out: BadgeCode[] = []
  if (c.reviews >= 1) out.push("FIRST_REVIEW")
  if (c.reviews >= 10) out.push("REVIEWER")
  if (c.photos >= 5) out.push("PHOTOGRAPHER")
  if (c.stayed >= 1) out.push("FIRST_STAY")
  if (c.stayed >= 10) out.push("TEN_STAYS")
  if (c.topics >= 1) out.push("FORUM_STARTER")
  if (c.topics + c.posts >= 25) out.push("FORUM_REGULAR")
  return out
}

/**
 * Kullanıcının hak ettiği rozetleri ekler (idempotent; geri almaz). Yeni verilen kodları döndürür.
 * Hata eylemi bozmaz: loglanır, [] döner. Rozet satırı (migration) yoksa o kod atlanır.
 * Çağıran, sonuç boş değilse (ya da emin olmak için her zaman) `updateTag("user:<id>")` çağırmalıdır.
 */
export async function evaluateBadges(userId: string): Promise<BadgeCode[]> {
  try {
    const [counts, written] = await Promise.all([
      getUserContributionCounts(userId),
      // Yorum rozetleri yalnızca yazılı yorumları sayar (yalnızca puan sayılmaz).
      prisma.review.count({ where: { authorId: userId, status: "PUBLISHED", body: { not: "" } } }),
    ])
    const codes = earnedCodes({ ...counts, reviews: written })
    if (codes.length === 0) return []
    const [badges, have] = await Promise.all([
      prisma.badge.findMany({ where: { code: { in: codes } }, select: { id: true, code: true } }),
      prisma.userBadge.findMany({ where: { userId, badge: { code: { in: codes } } }, select: { badge: { select: { code: true } } } }),
    ])
    const owned = new Set(have.map((h) => h.badge.code))
    const missing = badges.filter((b) => !owned.has(b.code))
    if (missing.length === 0) return []
    // skipDuplicates: eşzamanlı değerlendirmeler birbirini bozmaz
    const res = await prisma.userBadge.createMany({ data: missing.map((b) => ({ userId, badgeId: b.id })), skipDuplicates: true })
    return res.count > 0 ? (missing.map((b) => b.code) as BadgeCode[]) : []
  } catch (err) {
    console.error("[badges] değerlendirilemedi", err)
    return []
  }
}

/** Kazanılan rozetler (en eski önce). Kazanılmamışlar için BADGES'tan farkını al. */
export async function listUserBadges(userId: string): Promise<UserBadgeItem[]> {
  const rows = await prisma.userBadge.findMany({
    where: { userId },
    orderBy: { awardedAt: "asc" },
    select: { awardedAt: true, badge: { select: { code: true } } },
  })
  const byCode = new Map<string, BadgeDef>(BADGES.map((b) => [b.code, b]))
  const out: UserBadgeItem[] = []
  for (const r of rows) {
    const def = byCode.get(r.badge.code)
    if (def) out.push({ ...def, awardedAt: r.awardedAt.toISOString() })
  }
  // Tanım sırasına göre göster (kazanma sırası aynı anda verilenlerde belirsiz)
  out.sort((a, b) => BADGES.findIndex((x) => x.code === a.code) - BADGES.findIndex((x) => x.code === b.code))
  return out
}
