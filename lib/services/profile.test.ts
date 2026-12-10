/** Entegrasyon testi: dev DB gerekir. Önbelleksiz yükleyiciyi (loadPublicProfile) sınar. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { BADGES, evaluateBadges } from "./badges"
import { setStayed } from "./camp-status"
import { loadPublicProfile, userTag } from "./profile"

const tag = `pftest-${Date.now()}`
const userIds: string[] = []
const campIds: string[] = []
let username = ""
let hiddenUsername = ""

beforeAll(async () => {
  for (const b of BADGES) await prisma.badge.upsert({ where: { code: b.code }, create: { code: b.code, name: b.name, description: b.description, icon: b.icon }, update: {} })
  username = `pf${Date.now().toString(36)}`
  const u = await prisma.user.create({ data: { email: `${tag}@test.local`, username, displayName: "Profil Testi", bio: "Selam", equipment: ["TENT", "CAR"], emailVerified: new Date() } })
  userIds.push(u.id)
  hiddenUsername = `${username}h`
  userIds.push((await prisma.user.create({ data: { email: `${tag}-h@test.local`, username: hiddenUsername, displayName: "Askıda", status: "SUSPENDED" } })).id)
  for (const [i, status] of (["PUBLISHED", "HIDDEN"] as const).entries()) {
    const c = await prisma.campsite.create({ data: { slug: `${tag}-${i}`, name: `${tag}-${i}`, kind: "CAMP_SITE", status: i === 0 ? status : "PUBLISHED", source: "USER", fee: i === 0 ? "FREE" : "PAID" } })
    campIds.push(c.id)
    await prisma.$executeRaw`UPDATE "Campsite" SET "location" = ST_SetSRID(ST_MakePoint(30.5, 36.8), 4326)::geography WHERE "id" = ${c.id}`
  }
  await setStayed(u.id, campIds[0], true)
  await setStayed(u.id, campIds[1], true)
  await prisma.campsite.update({ where: { id: campIds[1] }, data: { status: "HIDDEN" } }) // sonradan gizlendi
  await prisma.review.create({ data: { campsiteId: campIds[0], authorId: u.id, overall: 5, body: "Harika bir yer, çok beğendim. ".repeat(20), visitedOn: new Date("2026-07-01"), stayType: "TENT" } })
  const cat = await prisma.forumCategory.findFirstOrThrow({ select: { id: true } })
  await prisma.forumTopic.create({ data: { categoryId: cat.id, authorId: u.id, title: `${tag} konu`, slug: `${tag}-konu`, postCount: 3 } })
  await evaluateBadges(u.id)
})

afterAll(async () => {
  await prisma.forumTopic.deleteMany({ where: { authorId: { in: userIds } } })
  await prisma.campsite.deleteMany({ where: { id: { in: campIds } } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
  await prisma.$disconnect()
})

describe("loadPublicProfile", () => {
  it("içerik: sayaçlar, rozet, harita (yalnızca yayındaki kamp), son yorum/konu", async () => {
    const p = (await loadPublicProfile(username.toUpperCase()))! // büyük harf de bulunur
    expect(p).toMatchObject({ username, displayName: "Profil Testi", bio: "Selam", equipment: ["TENT", "CAR"], empty: false, image: null })
    expect(p.counts).toMatchObject({ reviews: 1, topics: 1, stayed: 1 })
    expect(p.badges.map((b) => b.code).sort()).toEqual(["FIRST_REVIEW", "FIRST_STAY", "FORUM_STARTER"])
    expect(p.map).toMatchObject({ total: 1, free: 1, caravans: 0 })
    expect(p.map.freePath).toMatch(/^M[\d.]+ [\d.]+h0$/)
    expect(p.map.bands.join("")).toBeTruthy()
    expect(p.map.featured.map((f) => f.slug)).toEqual([`${tag}-0`])
    expect(p.recentReviews).toHaveLength(1)
    expect(p.recentReviews[0].excerpt.length).toBeLessThanOrEqual(201)
    expect(p.recentReviews[0].campsite.slug).toBe(`${tag}-0`)
    expect(p.recentTopics[0]).toMatchObject({ title: `${tag} konu`, replyCount: 2 })
  })
  it("KVKK: e-posta, rol, durum ve tercihler dönmez", async () => {
    const p = await loadPublicProfile(username)
    const json = JSON.stringify(p)
    expect(json).not.toContain("@test.local")
    for (const k of ["email", "passwordHash", "role", "status", "notify", "suspendedUntil"]) expect(json).not.toContain(`"${k}`)
  })
  it("ACTIVE olmayan, silinmiş ve bilinmeyen üye: null", async () => {
    expect(await loadPublicProfile(hiddenUsername)).toBeNull()
    expect(await loadPublicProfile("yok_boyle_biri")).toBeNull()
    await prisma.user.update({ where: { id: userIds[0] }, data: { deletedAt: new Date(), status: "DELETED" } })
    expect(await loadPublicProfile(username)).toBeNull()
  })
  it("etiket biçimi", () => {
    expect(userTag("abc")).toBe("user:abc")
  })
})
