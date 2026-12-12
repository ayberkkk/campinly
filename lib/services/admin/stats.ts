import "server-only"
import { assertCan, type AuthzUser } from "@/lib/authz"
import { getEnv } from "@/lib/env"
import { DRAFT_PHOTO_WHERE } from "@/lib/services/forum-photos"
import { prisma } from "@/lib/db"

/**
 * Pano sayıları (aşama f, dilim 1). Kuyruk ve 7/30 gün sayıları her moderatör+ için; büyüme serisi ve Google sayacı
 * yalnızca admin (`stats.view`). Hepsi önbelleksiz (admin sayfaları dinamik).
 */

export type QueueCounts = {
  /** Açık şikâyeti olan FARKLI hedef sayısı. */
  openReportTargets: number
  pendingPhotos: number
}

export async function getQueueCounts(viewer: AuthzUser): Promise<QueueCounts> {
  assertCan(viewer, "admin.access")
  const [rows, pendingPhotos] = await Promise.all([
    prisma.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM (SELECT 1 FROM "Report" WHERE "status" = 'OPEN' GROUP BY "targetType", "targetId") g`,
    prisma.photo.count({ where: { status: "PENDING", source: "USER", NOT: DRAFT_PHOTO_WHERE } }),
  ])
  return { openReportTargets: rows[0]?.n ?? 0, pendingPhotos }
}

export type ActivityCounts = { newUsers: number; reviews: number; topics: number; posts: number; photos: number }
export type ActivityWindows = { days7: ActivityCounts; days30: ActivityCounts }

async function countsSince(since: Date): Promise<ActivityCounts> {
  const gte = { gte: since }
  const [newUsers, reviews, topics, posts, photos] = await Promise.all([
    prisma.user.count({ where: { createdAt: gte, status: { not: "DELETED" } } }),
    prisma.review.count({ where: { createdAt: gte, status: { not: "DELETED" } } }),
    prisma.forumTopic.count({ where: { createdAt: gte, status: { not: "DELETED" } } }),
    // Konu açılış iletileri "konu" sayısında; "ileti" yalnızca yanıtlar.
    prisma.forumPost.count({ where: { createdAt: gte, status: { not: "DELETED" }, isFirstPost: false } }),
    prisma.photo.count({ where: { createdAt: gte, source: "USER", status: { not: "DELETED" }, NOT: DRAFT_PHOTO_WHERE } }),
  ])
  return { newUsers, reviews, topics, posts, photos }
}

/** Son 7 ve 30 günün sayıları (herkes: moderatör+). Silinmiş içerik/üyeler sayılmaz. */
export async function getActivityCounts(viewer: AuthzUser, now = new Date()): Promise<ActivityWindows> {
  assertCan(viewer, "admin.access")
  const day = 86_400_000
  const [days7, days30] = await Promise.all([countsSince(new Date(now.getTime() - 7 * day)), countsSince(new Date(now.getTime() - 30 * day))])
  return { days7, days30 }
}

export type GrowthPoint = { /** YYYY-MM-DD (Europe/Istanbul) */ date: string; newUsers: number; reviews: number; posts: number }

const TZ = "Europe/Istanbul"
const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d)

/** Son `days` (varsayılan 30) günün günlük serisi, eksik günler 0; eskiden yeniye. Yalnızca admin (`stats.view`). */
export async function getGrowthSeries(viewer: AuthzUser, days = 30, now = new Date()): Promise<GrowthPoint[]> {
  assertCan(viewer, "stats.view")
  const n = Math.min(Math.max(Math.trunc(days) || 30, 1), 90)
  const keys: string[] = []
  for (let i = n - 1; i >= 0; i--) keys.push(dayKey(new Date(now.getTime() - i * 86_400_000)))
  const since = new Date(now.getTime() - (n + 1) * 86_400_000)
  type Row = { d: string; c: number }
  const [users, reviews, posts] = await Promise.all([
    prisma.$queryRaw<Row[]>`SELECT to_char(("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Istanbul')::date, 'YYYY-MM-DD') AS d, count(*)::int AS c FROM "User" WHERE "createdAt" >= ${since} AND "status" <> 'DELETED' GROUP BY 1`,
    prisma.$queryRaw<Row[]>`SELECT to_char(("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Istanbul')::date, 'YYYY-MM-DD') AS d, count(*)::int AS c FROM "Review" WHERE "createdAt" >= ${since} AND "status" <> 'DELETED' GROUP BY 1`,
    prisma.$queryRaw<Row[]>`SELECT to_char(("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Istanbul')::date, 'YYYY-MM-DD') AS d, count(*)::int AS c FROM "ForumPost" WHERE "createdAt" >= ${since} AND "status" <> 'DELETED' GROUP BY 1`,
  ])
  const m = (rows: Row[]) => new Map(rows.map((r) => [r.d, r.c]))
  const [u, r, p] = [m(users), m(reviews), m(posts)]
  return keys.map((date) => ({ date, newUsers: u.get(date) ?? 0, reviews: r.get(date) ?? 0, posts: p.get(date) ?? 0 }))
}

export type GoogleUsageToday = {
  /** GOOGLE_PLACES_ENABLED: kapalıysa arayüz "Google kutusu kapalı" notu gösterir. */
  enabled: boolean
  date: string
  detailsCalls: number
  textSearchCalls: number
  blockedByLimit: number
  total: number
  dailyLimit: number
}

/** Bugünün Google Places çağrı sayacı (satır yoksa 0). Yalnızca admin. */
export async function getGoogleUsageToday(viewer: AuthzUser, now = new Date()): Promise<GoogleUsageToday> {
  assertCan(viewer, "stats.view")
  const date = dayKey(now)
  const row = await prisma.googlePlacesUsage.findUnique({ where: { date: new Date(`${date}T00:00:00.000Z`) } })
  const env = getEnv()
  const detailsCalls = row?.detailsCalls ?? 0
  const textSearchCalls = row?.textSearchCalls ?? 0
  return {
    enabled: env.GOOGLE_PLACES_ENABLED,
    date,
    detailsCalls,
    textSearchCalls,
    blockedByLimit: row?.blockedByLimit ?? 0,
    total: detailsCalls + textSearchCalls,
    dailyLimit: env.GOOGLE_PLACES_DAILY_LIMIT,
  }
}
