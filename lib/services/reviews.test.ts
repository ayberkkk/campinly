/** Entegrasyon testi: seed edilmiş dev DB gerekir. Kendi kamp/kullanıcısını oluşturup temizler. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { deleteReview, getOwnReview, saveReview } from "./reviews"


const tag = `rvtest-${Date.now()}`
let campsiteId = ""
const userIds: string[] = []

const input = (overall: number, extra: Record<string, unknown> = {}) => ({
  overall,
  body: "Gerçek bir deneyim yazısı, yeterince uzun.",
  visitedOn: "2026-07",
  stayType: "TENT" as const,
  ...extra,
})

beforeAll(async () => {
  const c = await prisma.campsite.create({
    data: { slug: tag, name: tag, kind: "CAMP_SITE", status: "PUBLISHED", source: "USER", fee: "UNKNOWN" },
  })
  campsiteId = c.id
  for (const n of ["a", "b"]) {
    const u = await prisma.user.create({ data: { email: `${tag}-${n}@test.local`, username: `rv${Date.now().toString(36)}${n}`, displayName: `Test ${n}`, emailVerified: new Date() } })
    userIds.push(u.id)
  }
})

afterAll(async () => {
  await prisma.review.deleteMany({ where: { campsiteId } })
  await prisma.campsite.deleteMany({ where: { id: campsiteId } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
  await prisma.$disconnect()
})

describe("reviews servisi", () => {
  it("yorum puan özetini günceller; ikinci kayıt aynı yorumu düzenler ve sürüm saklar", async () => {
    const r1 = await saveReview({ campsiteId, userId: userIds[0], input: input(5, { cleanliness: 4 }) })
    expect(r1.created).toBe(true)
    let c = await prisma.campsite.findUniqueOrThrow({ where: { id: campsiteId } })
    expect(c.ratingCount).toBe(1)
    expect(c.ratingAvg).toBe(5)

    await saveReview({ campsiteId, userId: userIds[1], input: input(3) })
    c = await prisma.campsite.findUniqueOrThrow({ where: { id: campsiteId } })
    expect(c.ratingCount).toBe(2)
    expect(c.ratingAvg).toBe(4)
    expect((c.subRatingAvgs as Record<string, number | null>).cleanliness).toBe(4)

    const r1b = await saveReview({ campsiteId, userId: userIds[0], input: input(1) })
    expect(r1b.created).toBe(false)
    expect(r1b.reviewId).toBe(r1.reviewId)
    expect(await prisma.review.count({ where: { campsiteId, authorId: userIds[0] } })).toBe(1)
    expect(await prisma.reviewRevision.count({ where: { reviewId: r1.reviewId } })).toBe(1)
    c = await prisma.campsite.findUniqueOrThrow({ where: { id: campsiteId } })
    expect(c.ratingAvg).toBe(2)
    const own = await getOwnReview(campsiteId, userIds[0])
    expect(own?.overall).toBe(1)
    expect(own?.visitedMonth).toBe("2026-07")
  })

  it("silinen yorum ortalamadan çıkar, sonra yeniden yazılabilir", async () => {
    const own = await prisma.review.findFirstOrThrow({ where: { campsiteId, authorId: userIds[0] } })
    expect(await deleteReview(own.id)).not.toBeNull()
    let c = await prisma.campsite.findUniqueOrThrow({ where: { id: campsiteId } })
    expect(c.ratingCount).toBe(1)
    expect(c.ratingAvg).toBe(3)
    expect(await getOwnReview(campsiteId, userIds[0])).toBeNull()
    expect(await deleteReview(own.id)).toBeNull()

    const again = await saveReview({ campsiteId, userId: userIds[0], input: input(5) })
    expect(again.created).toBe(true)
    c = await prisma.campsite.findUniqueOrThrow({ where: { id: campsiteId } })
    expect(c.ratingCount).toBe(2)
  })

  it("moderatörün gizlediği yorum düzenlemeyle yayına dönmez", async () => {
    await prisma.review.updateMany({ where: { campsiteId, authorId: userIds[1] }, data: { status: "HIDDEN" } })
    await saveReview({ campsiteId, userId: userIds[1], input: input(4) })
    const r = await prisma.review.findFirstOrThrow({ where: { campsiteId, authorId: userIds[1] } })
    expect(r.status).toBe("HIDDEN")
  })
})
