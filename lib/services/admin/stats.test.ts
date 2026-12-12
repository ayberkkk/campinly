/** Entegrasyon testi: dev DB gerekir. Yalnızca mutlak değil, ARTIŞ ve yapı doğrulanır (dev DB ortak). */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { ForbiddenError } from "@/lib/authz"
import { prisma } from "@/lib/db"
import { getActivityCounts, getGoogleUsageToday, getGrowthSeries, getQueueCounts, getSearchSummary, getSignInCounts } from "./stats"
import { actor, cleanup, mkCamp, mkReport, mkReview, mkUser } from "./test-helpers"

const userIds: string[] = []
const campIds: string[] = []
let admin: Awaited<ReturnType<typeof mkUser>>
let mod: Awaited<ReturnType<typeof mkUser>>

beforeAll(async () => {
  admin = await mkUser(userIds, "adm", { role: "ADMIN" })
  mod = await mkUser(userIds, "mod", { role: "MODERATOR" })
})

afterAll(async () => {
  await cleanup({ userIds, campIds })
  await prisma.$disconnect()
})

describe("pano istatistikleri", () => {
  it("kuyruk sayıları: açık şikâyet HEDEFİ (aynı hedef tek) ve bekleyen fotoğraf", async () => {
    const before = await getQueueCounts(actor(mod))
    const camp = await mkCamp(campIds, "st")
    const r = await mkReview(camp.id, mod.id, 4)
    await mkReport(admin.id, "REVIEW", r.id)
    await mkReport(mod.id, "REVIEW", r.id)
    await prisma.photo.create({ data: { uploaderId: mod.id, source: "USER", campsiteId: camp.id, storageKey: "x", width: 1, height: 1, variants: {}, status: "PENDING" } })
    const after = await getQueueCounts(actor(mod))
    expect(after.openReportTargets).toBe(before.openReportTargets + 1)
    expect(after.pendingPhotos).toBe(before.pendingPhotos + 1)
  })

  it("7/30 gün sayıları yeni üye, yorum ve fotoğrafı içerir; 30 gün ≥ 7 gün", async () => {
    const w = await getActivityCounts(actor(mod))
    expect(w.days30.newUsers).toBeGreaterThanOrEqual(w.days7.newUsers)
    expect(w.days7.newUsers).toBeGreaterThanOrEqual(2)
    expect(w.days7.reviews).toBeGreaterThanOrEqual(1)
    expect(w.days7.photos).toBeGreaterThanOrEqual(1)
    for (const k of ["newUsers", "reviews", "topics", "posts", "photos"] as const) expect(w.days7[k]).toBeGreaterThanOrEqual(0)
  })

  it("giriş yöntemi dağılımı ve arama özeti yalnızca admin; Google üyesi tek grupta sayılır", async () => {
    await expect(getSignInCounts(actor(mod))).rejects.toBeInstanceOf(ForbiddenError)
    await expect(getSearchSummary(actor(mod))).rejects.toBeInstanceOf(ForbiddenError)
    const g = await mkUser(userIds, "gog")
    await prisma.user.update({ where: { id: g.id }, data: { passwordHash: null } })
    const before = await getSignInCounts(actor(admin))
    await prisma.account.create({ data: { userId: g.id, type: "oidc", provider: "google", providerAccountId: `g-${g.id}` } })
    expect((await getSignInCounts(actor(admin))).google).toBe(before.google + 1)
    const s = await getSearchSummary(actor(admin))
    expect(s.sitemapUrls).toBeGreaterThanOrEqual(8)
    expect(s.publishedPosts + s.draftPosts).toBe(await prisma.blogPost.count())
  })

  it("büyüme serisi yalnızca admin; 30 günlük, eksik gün 0, bugün yeni üyeleri sayar", async () => {
    await expect(getGrowthSeries(actor(mod))).rejects.toBeInstanceOf(ForbiddenError)
    const s = await getGrowthSeries(actor(admin), 30)
    expect(s).toHaveLength(30)
    expect(s[0].date < s[29].date).toBe(true)
    expect(s.every((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.date) && p.newUsers >= 0 && p.reviews >= 0 && p.posts >= 0)).toBe(true)
    expect(s[29].newUsers).toBeGreaterThanOrEqual(2)
    expect(s[29].reviews).toBeGreaterThanOrEqual(1)
  })

  it("Google sayacı yalnızca admin; kayıt yoksa 0", async () => {
    await expect(getGoogleUsageToday(actor(mod))).rejects.toBeInstanceOf(ForbiddenError)
    const g = await getGoogleUsageToday(actor(admin), new Date("2001-01-01T12:00:00Z"))
    expect(g).toMatchObject({ date: "2001-01-01", detailsCalls: 0, textSearchCalls: 0, blockedByLimit: 0, total: 0 })
    expect(typeof g.enabled).toBe("boolean")
  })
})
