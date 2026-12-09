/** Entegrasyon testi: dev DB gerekir. Rozet satırlarını (migration'daki gibi) kendisi upsert eder. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { BADGES, earnedCodes, evaluateBadges, listUserBadges } from "./badges"
import { setStayed } from "./camp-status"

const tag = `bdtest-${Date.now()}`
const campIds: string[] = []
let userId = ""

beforeAll(async () => {
  for (const b of BADGES) {
    await prisma.badge.upsert({ where: { code: b.code }, create: { code: b.code, name: b.name, description: b.description, icon: b.icon }, update: {} })
  }
  userId = (await prisma.user.create({ data: { email: `${tag}@test.local`, username: `bd${Date.now().toString(36)}`, displayName: "Rozet Testi", emailVerified: new Date() } })).id
  for (let i = 0; i < 10; i++) {
    campIds.push((await prisma.campsite.create({ data: { slug: `${tag}-${i}`, name: `${tag}-${i}`, kind: "CAMP_SITE", status: "PUBLISHED", source: "USER", fee: "UNKNOWN" } })).id)
  }
})

afterAll(async () => {
  await prisma.campsite.deleteMany({ where: { id: { in: campIds } } })
  await prisma.user.deleteMany({ where: { id: userId } })
  await prisma.$disconnect()
})

describe("earnedCodes", () => {
  it("eşikler", () => {
    const z = { reviews: 0, photos: 0, topics: 0, posts: 0, stayed: 0 }
    expect(earnedCodes(z)).toEqual([])
    expect(earnedCodes({ ...z, reviews: 10 })).toEqual(["FIRST_REVIEW", "REVIEWER"])
    expect(earnedCodes({ ...z, photos: 4 })).toEqual([])
    expect(earnedCodes({ ...z, photos: 5 })).toEqual(["PHOTOGRAPHER"])
    expect(earnedCodes({ ...z, stayed: 10 })).toEqual(["FIRST_STAY", "TEN_STAYS"])
    expect(earnedCodes({ ...z, topics: 1, posts: 23 })).toEqual(["FORUM_STARTER"])
    expect(earnedCodes({ ...z, topics: 1, posts: 24 })).toEqual(["FORUM_STARTER", "FORUM_REGULAR"])
  })
})

describe("evaluateBadges", () => {
  it("katkı yokken hiçbir şey vermez", async () => {
    expect(await evaluateBadges(userId)).toEqual([])
    expect(await listUserBadges(userId)).toEqual([])
  })
  it("kamp yaptım → FIRST_STAY; tekrar çağrı idempotent; 10 kamp → TEN_STAYS", async () => {
    await setStayed(userId, campIds[0], true) // evaluateBadges'ı kendisi çağırır
    expect((await listUserBadges(userId)).map((b) => b.code)).toEqual(["FIRST_STAY"])
    expect(await evaluateBadges(userId)).toEqual([])
    expect(await prisma.userBadge.count({ where: { userId } })).toBe(1)

    for (const id of campIds.slice(1)) await setStayed(userId, id, true)
    expect((await listUserBadges(userId)).map((b) => b.code)).toEqual(["FIRST_STAY", "TEN_STAYS"])
  })
  it("eşzamanlı çağrılar çift satır üretmez; kazanılan geri alınmaz", async () => {
    await Promise.all([evaluateBadges(userId), evaluateBadges(userId), evaluateBadges(userId)])
    expect(await prisma.userBadge.count({ where: { userId } })).toBe(2)
    for (const id of campIds) await setStayed(userId, id, false)
    await evaluateBadges(userId)
    expect((await listUserBadges(userId)).map((b) => b.code)).toEqual(["FIRST_STAY", "TEN_STAYS"])
  })
  it("olmayan kullanıcı için hata fırlatmaz", async () => {
    expect(await evaluateBadges("yok-boyle-biri")).toEqual([])
  })
})
