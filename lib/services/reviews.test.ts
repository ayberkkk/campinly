/** Entegrasyon testi: seed edilmiş dev DB gerekir. Kendi kamp/kullanıcısını oluşturup temizler. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { deleteReview, getOwnReview, saveReview, WrittenReviewError } from "./reviews"
import { loadCampsiteBySlug } from "./campsites"
import { createSuggestion, SuggestLinkError } from "./suggest"
import { getEnv } from "@/lib/env"
import { suggestSchema } from "@/lib/validation/suggest"
import { trustedPostCount } from "./trust"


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

  it("yalnızca puan (boş metin) kaydedilir, ortalamaya girer ve yeni üye eşiğine sayılmaz", async () => {
    const u = await prisma.user.create({ data: { email: `${tag}-p@test.local`, username: `rv${Date.now().toString(36)}p`, displayName: "Test p", emailVerified: new Date() } })
    userIds.push(u.id)
    const before = await prisma.campsite.findUniqueOrThrow({ where: { id: campsiteId } })
    const r = await saveReview({ campsiteId, userId: u.id, input: input(1, { body: "" }) })
    expect(r.created).toBe(true)
    expect((await getOwnReview(campsiteId, u.id))?.body).toBe("")
    const after = await prisma.campsite.findUniqueOrThrow({ where: { id: campsiteId } })
    expect(after.ratingCount).toBe(before.ratingCount + 1)
    expect(after.ratingAvg).toBeLessThan(before.ratingAvg)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).approvedPostCount).toBe(1)
    expect(await trustedPostCount(u.id)).toBe(0)
    await saveReview({ campsiteId, userId: u.id, input: input(1) })
    expect(await trustedPostCount(u.id)).toBe(1)
  })

  it("yazılı yorum boş metinle ezilemez; yorum ve puan aynen kalır", async () => {
    const before = await prisma.review.findFirstOrThrow({ where: { campsiteId, authorId: userIds[0] } })
    await expect(saveReview({ campsiteId, userId: userIds[0], input: input(2, { body: "" }) })).rejects.toBeInstanceOf(WrittenReviewError)
    const after = await prisma.review.findFirstOrThrow({ where: { campsiteId, authorId: userIds[0] } })
    expect(after).toMatchObject({ body: before.body, overall: before.overall })
  })

  it("yalnızca puan yorum rozeti vermez ve listeye girmez; metin eklenince ikisi de olur", async () => {
    const u = await prisma.user.create({ data: { email: `${tag}-r@test.local`, username: `rv${Date.now().toString(36)}r`, displayName: "Test r", emailVerified: new Date() } })
    userIds.push(u.id)
    const badge = () => prisma.userBadge.count({ where: { userId: u.id, badge: { code: "FIRST_REVIEW" } } })
    const listed = async () => {
      const found = await loadCampsiteBySlug(tag)
      if (found.type !== "found") throw new Error("kamp yok")
      return found.campsite
    }
    // Detay yüklemesi konum ister.
    await prisma.$executeRaw`UPDATE "Campsite" SET "location" = ST_SetSRID(ST_MakePoint(30.5, 36.8), 4326)::geography WHERE "id" = ${campsiteId}`
    const { reviewId } = await saveReview({ campsiteId, userId: u.id, input: input(4, { body: "" }) })
    expect(await badge()).toBe(0)
    let c = await listed()
    expect(c.recentReviews.some((r) => r.id === reviewId)).toBe(false)
    expect(c.reviewCount).toBe(c.writtenReviewCount + 1)

    await saveReview({ campsiteId, userId: u.id, input: input(4) })
    expect(await badge()).toBe(1)
    c = await listed()
    expect(c.recentReviews.some((r) => r.id === reviewId)).toBe(true)
  })

  it("yalnızca puanlar yeni üyenin bağlantı sınırını kaldırmaz", async () => {
    const threshold = getEnv().NEW_USER_LINK_THRESHOLD
    const u = await prisma.user.create({ data: { email: `${tag}-t@test.local`, username: `rv${Date.now().toString(36)}t`, displayName: "Test t", emailVerified: new Date(), approvedPostCount: threshold - 1 } })
    userIds.push(u.id)
    await saveReview({ campsiteId, userId: u.id, input: input(5, { body: "" }) })
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).approvedPostCount).toBe(threshold)
    const actor = { id: u.id, role: "MEMBER" as const, status: "ACTIVE" as const, emailVerified: true, needsConsent: false, suspendedUntil: null }
    const suggestion = suggestSchema.parse({ name: "Deneme Alanı", kind: "CAMP_SITE", lat: "36.8", lng: "30.5", hasWater: "", hasElectricity: "", hasShower: "", hasToilet: "", petsAllowed: "", tentsAllowed: "", caravansAllowed: "", nearSea: "", forested: "", fee: "UNKNOWN", feeNote: "", description: "", website: "https://ornek.com", phone: "", note: "" })
    await expect(createSuggestion(actor, suggestion)).rejects.toBeInstanceOf(SuggestLinkError)
  })

  it("moderatörün gizlediği yorum düzenlemeyle yayına dönmez", async () => {
    await prisma.review.updateMany({ where: { campsiteId, authorId: userIds[1] }, data: { status: "HIDDEN" } })
    await saveReview({ campsiteId, userId: userIds[1], input: input(4) })
    const r = await prisma.review.findFirstOrThrow({ where: { campsiteId, authorId: userIds[1] } })
    expect(r.status).toBe("HIDDEN")
  })
})
