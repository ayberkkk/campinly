/** Entegrasyon testi (dev DB): ad kuralı TS/SQL eşliği, puan eşik sayımları, üye katkı sayıları. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { Prisma, prisma } from "@/lib/db"
import { isUnnamed } from "@/lib/ui/display-name"
import { countByMinRating, getUserContributionCounts, junkFlag, listStayedWithoutReview, searchCampsites } from "./campsites"

const tag = `cxtest-${Date.now()}`
const userIds: string[] = []
const campIds: string[] = []

afterAll(async () => {
  await prisma.campsiteStay.deleteMany({ where: { userId: { in: userIds } } })
  await prisma.favorite.deleteMany({ where: { userId: { in: userIds } } })
  await prisma.review.deleteMany({ where: { authorId: { in: userIds } } })
  await prisma.campsite.deleteMany({ where: { id: { in: campIds } } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
  await prisma.$disconnect()
})

describe("ad kuralı: TS ve SQL aynası eşleşir", () => {
  const samples = ["Garden Camping - Kamp Alani 500 лир", "Место под палатку", "Camp Место под палатку", "Лагерь Camp", "بيت فارس", "Ayder Yaylası", "İğneada durak-1", "İsimsiz kamp alanı", "2 tents", "1500"]
  it("DB'deki tüm adlar + örnekler: aynı karar", async () => {
    const rows = await prisma.$queryRaw<{ name: string; junk: boolean }[]>(Prisma.sql`SELECT DISTINCT c."name", ${junkFlag()} AS junk FROM "Campsite" c`)
    const extra = await prisma.$queryRaw<{ name: string; junk: boolean }[]>(Prisma.sql`SELECT c."name", ${junkFlag()} AS junk FROM (SELECT unnest(${samples}::text[]) AS name) c`)
    const bad = [...rows, ...extra].filter((r) => r.junk !== isUnnamed(r.name))
    expect(bad.map((r) => r.name)).toEqual([])
    expect(extra.find((r) => r.name.startsWith("Garden"))?.junk).toBe(false)
  })
})

describe("countByMinRating", () => {
  it("eşikler azalan, tutarlı ve minRating yok sayılır", async () => {
    const c = await countByMinRating({})
    expect(c[3]).toBeGreaterThanOrEqual(c[4])
    expect(c[4]).toBeGreaterThanOrEqual(c[5])
    expect((await countByMinRating({ minRating: 5 }))).toEqual(c)
    for (const k of [3, 4, 5] as const) expect((await searchCampsites({ minRating: k, pageSize: 1 })).total).toBe(c[k])
  })
  it("bbox ile daralır", async () => {
    const all = await countByMinRating({})
    const none = await countByMinRating({ bbox: [0, 0, 1, 1] })
    expect(none).toEqual({ 3: 0, 4: 0, 5: 0 })
    expect(all[3]).toBeGreaterThanOrEqual(none[3])
  })
})

describe("üye katkı sayıları", () => {
  let userId = ""
  beforeAll(async () => {
    const u = await prisma.user.create({ data: { email: `${tag}@test.local`, username: `cx${Date.now().toString(36)}`, displayName: "Test", emailVerified: new Date() } })
    userId = u.id
    userIds.push(u.id)
    for (const n of ["a", "b", "c"]) {
      const c = await prisma.campsite.create({ data: { slug: `${tag}-${n}`, name: `Katkı ${n} ${tag}`, kind: "CAMP_SITE", status: n === "c" ? "HIDDEN" : "PUBLISHED", source: "USER", fee: "UNKNOWN" } })
      campIds.push(c.id)
    }
  })
  it("boş üye sıfır döner", async () => {
    expect(await getUserContributionCounts(userId)).toEqual({ reviews: 0, photos: 0, topics: 0, posts: 0, favorites: 0, stayed: 0 })
    expect(await listStayedWithoutReview(userId, 5)).toEqual([])
  })
  it("yalnızca yayındaki kamplar sayılır; yorumlu kamp 'yorumsuz' listesinden düşer", async () => {
    const [a, b, c] = campIds
    await prisma.campsiteStay.createMany({ data: [a, b, c].map((campsiteId) => ({ campsiteId, userId })) })
    await prisma.favorite.create({ data: { userId, campsiteId: a, list: "FAVORITE" } })
    await prisma.favorite.create({ data: { userId, campsiteId: c, list: "FAVORITE" } })
    const counts = await getUserContributionCounts(userId)
    expect(counts).toMatchObject({ favorites: 1, stayed: 2, reviews: 0 })
    expect((await listStayedWithoutReview(userId)).map((x) => x.slug).sort()).toEqual([`${tag}-a`, `${tag}-b`])
    await prisma.review.create({ data: { campsiteId: a, authorId: userId, overall: 4, body: "Güzel yerdi, tekrar gideriz.", visitedOn: new Date("2026-06-01"), stayType: "TENT" } })
    expect((await getUserContributionCounts(userId)).reviews).toBe(1)
    expect((await listStayedWithoutReview(userId)).map((x) => x.slug)).toEqual([`${tag}-b`])
    // Gizlenen yorum hâlâ "puanlanmış" sayılır (kutu da çıkmaz); silinen yorumun kampı listeye döner.
    await prisma.review.updateMany({ where: { campsiteId: a, authorId: userId }, data: { status: "HIDDEN" } })
    expect((await listStayedWithoutReview(userId)).map((x) => x.slug)).toEqual([`${tag}-b`])
    await prisma.review.updateMany({ where: { campsiteId: a, authorId: userId }, data: { status: "DELETED" } })
    await prisma.campsiteStay.update({ where: { campsiteId_userId: { campsiteId: a, userId } }, data: { createdAt: new Date(Date.now() + 60_000) } })
    expect((await listStayedWithoutReview(userId)).map((x) => x.slug)).toEqual([`${tag}-a`, `${tag}-b`])
    expect((await listStayedWithoutReview(userId, 1)).map((x) => x.slug)).toEqual([`${tag}-a`])
  })
})
