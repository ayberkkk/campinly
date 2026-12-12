/** Entegrasyon testi: seed edilmiş dev DB gerekir. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { clearForumGateCache, isReservedForumSlug, resolveForumGate, RESERVED_FORUM_SLUGS } from "./forum-gate"

const tag = `fgtest-${Date.now()}`
let userId = ""
let catSlug = ""
let topicId = ""

beforeAll(async () => {
  userId = (await prisma.user.create({ data: { email: `${tag}@test.local`, username: `fg${Date.now().toString(36)}`, displayName: "Gate", emailVerified: new Date() } })).id
  const cat = await prisma.forumCategory.findFirstOrThrow({ select: { id: true, slug: true } })
  catSlug = cat.slug
  topicId = (await prisma.forumTopic.create({ data: { categoryId: cat.id, authorId: userId, title: tag, slug: tag, postCount: 1 } })).id
})
beforeEach(() => clearForumGateCache())
afterAll(async () => {
  await prisma.forumTopic.deleteMany({ where: { authorId: userId } })
  await prisma.user.deleteMany({ where: { id: userId } })
  await prisma.$disconnect()
})

describe("resolveForumGate", () => {
  it("kategori: var → ok, yok → notFound", async () => {
    expect(await resolveForumGate(catSlug, null)).toEqual({ type: "ok" })
    expect(await resolveForumGate("yok-boyle", null)).toEqual({ type: "notFound" })
  })
  it("konu: yayında + kategori eşleşmesi → ok; yanlış kategori / yok → notFound", async () => {
    expect(await resolveForumGate(catSlug, tag)).toEqual({ type: "ok" })
    expect(await resolveForumGate("yok-boyle", tag)).toEqual({ type: "notFound" })
    expect(await resolveForumGate(catSlug, "yok-boyle")).toEqual({ type: "notFound" })
  })
  it("gizli/silinmiş konu → notFound", async () => {
    for (const status of ["HIDDEN", "DELETED"] as const) {
      await prisma.forumTopic.update({ where: { id: topicId }, data: { status } })
      clearForumGateCache()
      expect(await resolveForumGate(catSlug, tag)).toEqual({ type: "notFound" })
    }
  })
})

describe("ayrılmış slug'lar", () => {
  it("yeni ve ara ayrılmıştır", () => {
    expect(isReservedForumSlug("ara")).toBe(true)
    expect(isReservedForumSlug("yeni")).toBe(true)
    expect(isReservedForumSlug("genel")).toBe(false)
  })
  it("hiçbir kategori ayrılmış slug kullanmaz (/forum/ara ve /forum/yeni çakışmasın)", async () => {
    const hit = await prisma.forumCategory.findMany({ where: { slug: { in: [...RESERVED_FORUM_SLUGS] } }, select: { slug: true } })
    expect(hit).toEqual([])
  })
})
