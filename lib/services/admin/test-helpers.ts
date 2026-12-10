/** Yönetim servisi testleri için ortak yardımcılar (yalnızca testlerden içe aktarılır; dev DB gerekir). */
import type { AuthzUser } from "@/lib/authz"
import { prisma } from "@/lib/db"
import { recomputeCampsiteStats } from "@/lib/services/reviews"

export const run = Date.now().toString(36)

export type TestUser = Awaited<ReturnType<typeof mkUser>>

export async function mkUser(bag: string[], key: string, data: Record<string, unknown> = {}) {
  const u = await prisma.user.create({
    data: { email: `adm-${run}-${key}@test.local`, username: `ad${run}${key}`.slice(0, 20), displayName: `Kişi ${key}`, emailVerified: new Date(), ...data },
  })
  bag.push(u.id)
  return u
}

export function actor(u: { id: string; role: string; status?: string }): AuthzUser {
  return { id: u.id, role: u.role as AuthzUser["role"], status: (u.status ?? "ACTIVE") as AuthzUser["status"], emailVerified: true }
}

export async function mkCamp(bag: string[], key: string) {
  const c = await prisma.campsite.create({ data: { slug: `adm-${run}-${key}`, name: `Kamp ${key}`, kind: "CAMP_SITE", status: "PUBLISHED", source: "USER", fee: "UNKNOWN" } })
  bag.push(c.id)
  return c
}

export async function mkReview(campsiteId: string, authorId: string, overall: number, body = "Güzel ve sakin bir yerdi, tekrar gelirim.") {
  const r = await prisma.review.create({ data: { campsiteId, authorId, overall, body, visitedOn: new Date("2026-06-01"), stayType: "TENT" } })
  await prisma.$transaction((tx) => recomputeCampsiteStats(tx, campsiteId))
  return r
}

export async function mkReport(reporterId: string, targetType: "REVIEW" | "REVIEW_REPLY" | "FORUM_TOPIC" | "FORUM_POST" | "PHOTO" | "USER" | "CAMPSITE", targetId: string, reason: "SPAM" | "HAKARET" | "YANLIS_BILGI" | "TELIF" | "DIGER" = "SPAM", note?: string) {
  return prisma.report.create({ data: { reporterId, targetType, targetId, reason, note } })
}

/** Tüm test verisini temizler (sıra: FK'ler). */
export async function cleanup(opts: { userIds: string[]; campIds: string[] }) {
  const { userIds, campIds } = opts
  await prisma.report.deleteMany({ where: { OR: [{ reporterId: { in: userIds } }, { handledById: { in: userIds } }] } })
  await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: { in: userIds } }, { targetId: { in: userIds } }] } })
  await prisma.notification.deleteMany({ where: { userId: { in: userIds } } })
  await prisma.forumTopic.deleteMany({ where: { authorId: { in: userIds } } })
  await prisma.photo.deleteMany({ where: { OR: [{ uploaderId: { in: userIds } }, { campsiteId: { in: campIds } }] } })
  await prisma.campsite.deleteMany({ where: { id: { in: campIds } } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
}
