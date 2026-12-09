/** Entegrasyon testi: dev DB gerekir. E-posta gönderimi sahte (Mailpit'e gitmez). */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

const sent: { to: string; subject: string; text: string }[] = []
vi.mock("@/lib/mail", async (orig) => {
  const actual = await orig<typeof import("@/lib/mail")>()
  return {
    ...actual,
    sendMailSafe: async (to: string, content: { subject: string; text: string }) => {
      sent.push({ to, subject: content.subject, text: content.text })
      return true
    },
  }
})

import { prisma } from "@/lib/db"
import { countUnread, listNotifications, markAllRead, notifyUsers, openNotification, type NotifyArgs } from "./notifications"

const tag = `nttest-${Date.now()}`
const U: Record<string, string> = {}
let categoryId = ""
let topicId = ""
let postId = ""
let topic2Id = ""
let post2Id = ""
let topicSlug = ""
let catSlug = ""
const campIds: string[] = []

async function mk(key: string, data: Record<string, unknown> = {}) {
  const u = await prisma.user.create({
    data: { email: `${tag}-${key}@test.local`, username: `nt${Date.now().toString(36)}${key}`, displayName: `Kişi ${key}`, emailVerified: new Date(), ...data },
  })
  U[key] = u.id
}

beforeAll(async () => {
  await mk("actor")
  await mk("sub")
  await mk("inappoff", { notifyInAppTopicReply: false })
  await mk("emailoff", { notifyEmailTopicReply: false })
  await mk("unverified", { emailVerified: null })
  await mk("suspended", { status: "SUSPENDED", suspendedUntil: new Date(Date.now() + 86400_000) })
  await mk("deleted", { status: "DELETED", deletedAt: new Date() })
  await mk("other")
  const cat = await prisma.forumCategory.findFirstOrThrow({ select: { id: true, slug: true } })
  categoryId = cat.id
  catSlug = cat.slug
  topicSlug = `${tag}-konu`
  const t = await prisma.forumTopic.create({ data: { categoryId, authorId: U.actor, title: "Test konusu", slug: topicSlug, postCount: 1 } })
  topicId = t.id
  postId = (await prisma.forumPost.create({ data: { topicId, authorId: U.actor, body: "merhaba", isFirstPost: true } })).id
  topic2Id = (await prisma.forumTopic.create({ data: { categoryId, authorId: U.actor, title: "Başka konu", slug: `${tag}-konu2`, postCount: 1 } })).id
  post2Id = (await prisma.forumPost.create({ data: { topicId: topic2Id, authorId: U.actor, body: "selam", isFirstPost: true } })).id
})

afterAll(async () => {
  await prisma.campsite.deleteMany({ where: { id: { in: campIds } } })
  await prisma.forumTopic.deleteMany({ where: { id: { in: [topicId, topic2Id] } } })
  await prisma.user.deleteMany({ where: { id: { in: Object.values(U) } } })
  await prisma.$disconnect()
})

const payload = () => ({ topicId, postId, categorySlug: catSlug, topicSlug, fromUserId: U.actor })
const args = (over: Partial<NotifyArgs> = {}): NotifyArgs => ({
  type: "TOPIC_REPLY",
  recipientIds: Object.values(U),
  actorId: U.actor,
  payload: payload(),
  throttle: { key: "topicId", value: topicId },
  email: { subject: "Test konusu", excerpt: "x".repeat(300), path: `/forum/${catSlug}/${topicSlug}#g-${postId}` },
  ...over,
})

describe("notifyUsers: tercih ve durum", () => {
  it("site içi tercihi kapalı, silinmiş, askıdaki ve eylemi yapan kişiye kayıt yazmaz", async () => {
    const jobs: (() => Promise<unknown>)[] = []
    const n = await notifyUsers(args(), { schedule: (_l, fn) => void jobs.push(fn) })
    const rows = await prisma.notification.findMany({ where: { userId: { in: Object.values(U) } } })
    const got = new Set(rows.map((r) => r.userId))
    expect([...got].sort()).toEqual([U.sub, U.emailoff, U.unverified, U.other].sort())
    expect(n).toBe(4)
    expect(rows.every((r) => r.type === "TOPIC_REPLY" && r.readAt === null && r.emailedAt === null)).toBe(true)

    // E-posta: yalnızca doğrulanmış + e-posta tercihi açık + ACTIVE (sub, other)
    expect(jobs.length).toBe(1)
    sent.length = 0
    await jobs[0]()
    expect(sent.map((s) => s.to).sort()).toEqual([`${tag}-sub@test.local`, `${tag}-other@test.local`].sort())
    expect(sent[0].subject).toContain("Kişi actor")
    expect(sent[0].text).toContain(`/hesap#bildirim-tercihleri`)
    expect(sent[0].text).toContain(`/forum/${catSlug}/${topicSlug}#g-${postId}`)
    expect(sent[0].text).toContain("x".repeat(160)) // alıntı ≤160 (+ "…" yok: kısaltma yalnızca kesme)
    expect(sent[0].text).not.toContain("x".repeat(161))
    const emailed = await prisma.notification.findMany({ where: { emailedAt: { not: null }, userId: { in: Object.values(U) } } })
    expect(emailed.map((e) => e.userId).sort()).toEqual([U.sub, U.other].sort())
  })

  it("kısma: okunmamış + e-postası gitmiş bildirim varken aynı konu için yeni e-posta gitmez, site içi gider", async () => {
    const jobs: (() => Promise<unknown>)[] = []
    sent.length = 0
    await notifyUsers(args({ recipientIds: [U.sub, U.other] }), { schedule: (_l, fn) => void jobs.push(fn) })
    await jobs[0]()
    expect(sent).toEqual([])
    expect(await prisma.notification.count({ where: { userId: U.sub } })).toBe(2)
    // Okununca kısma kalkar
    await markAllRead(U.sub)
    const jobs2: (() => Promise<unknown>)[] = []
    await notifyUsers(args({ recipientIds: [U.sub] }), { schedule: (_l, fn) => void jobs2.push(fn) })
    await jobs2[0]()
    expect(sent.map((s) => s.to)).toEqual([`${tag}-sub@test.local`])
  })

  it("başka konunun bildirimi kısmayı etkilemez", async () => {
    const jobs: (() => Promise<unknown>)[] = []
    sent.length = 0
    await notifyUsers(args({ recipientIds: [U.other], throttle: { key: "topicId", value: topic2Id }, payload: { ...payload(), topicId: topic2Id, postId: post2Id, topicSlug: `${tag}-konu2` } }), { schedule: (_l, fn) => void jobs.push(fn) })
    await jobs[0]()
    expect(sent.length).toBe(1)
  })
})

describe("listNotifications / openNotification", () => {
  it("yalnızca kendi bildirimleri; hedef var → bağlantı + ad; okundu işaretleme sahibe özel", async () => {
    const page = await listNotifications(U.other, 1)
    expect(page.total).toBe(page.items.length)
    expect(page.pageCount).toBe(1)
    expect(page.unread).toBe(await countUnread(U.other))
    const item = page.items.find((i) => i.subject === "Test konusu")!
    expect(item).toMatchObject({ type: "TOPIC_REPLY", read: false, removed: false, subject: "Test konusu", actor: { displayName: "Kişi actor" } })
    expect(item.href).toBe(`/forum/${catSlug}/${topicSlug}#g-${postId}`)

    // IDOR: başkası açamaz, okundu olmaz
    expect(await openNotification(U.sub, item.id)).toBeNull()
    expect((await prisma.notification.findUniqueOrThrow({ where: { id: item.id } })).readAt).toBeNull()
    // sahibi açar
    expect(await openNotification(U.other, item.id)).toEqual({ href: item.href })
    expect((await prisma.notification.findUniqueOrThrow({ where: { id: item.id } })).readAt).not.toBeNull()
    expect(await openNotification(U.other, "olmayan-bildirim")).toBeNull()
  })

  it("silinmiş hedef: kaldırıldı + bağlantısız; silinmiş yazan: actor null", async () => {
    await prisma.forumPost.update({ where: { id: postId }, data: { status: "DELETED" } })
    const page = await listNotifications(U.other, 1)
    expect(page.items.filter((i) => i.removed)).toHaveLength(2)
    expect(page.items.find((i) => i.removed)).toMatchObject({ href: null, subject: null })
    await prisma.forumPost.update({ where: { id: postId }, data: { status: "PUBLISHED" } })
    await prisma.user.update({ where: { id: U.actor }, data: { status: "DELETED", deletedAt: new Date() } })
    expect((await listNotifications(U.other, 1)).items.every((i) => i.actor === null)).toBe(true)
    await prisma.user.update({ where: { id: U.actor }, data: { status: "ACTIVE", deletedAt: null } })
  })

  it("20/sayfa sayfalama ve sayfa kıstırma; markAllRead", async () => {
    const rows = Array.from({ length: 25 }, () => ({ userId: U.inappoff, type: "REVIEW_REPLY" as const, payload: { reviewId: "yok", replyId: "yok", slug: "yok", fromUserId: U.actor } }))
    await prisma.notification.createMany({ data: rows })
    const p1 = await listNotifications(U.inappoff, 1)
    expect(p1.items.length).toBe(20)
    expect(p1.pageCount).toBe(2)
    expect(p1.items.every((i) => i.removed)).toBe(true)
    const p2 = await listNotifications(U.inappoff, 2)
    expect(p2.items.length).toBe(5)
    expect((await listNotifications(U.inappoff, 99)).page).toBe(2)
    expect((await listNotifications(U.inappoff, -3)).page).toBe(1)
    expect(await countUnread(U.inappoff)).toBe(25)
    expect(await markAllRead(U.inappoff)).toBe(25)
    expect(await countUnread(U.inappoff)).toBe(0)
    expect(await countUnread(U.other)).toBeGreaterThanOrEqual(1) // başkasınınkine dokunmaz
  })

  it("yorum yanıtı: kamp bağlantısı ve kamp adı", async () => {
    const camp = await prisma.campsite.create({ data: { slug: `${tag}-camp`, name: "Test Kampı", kind: "CAMP_SITE", status: "PUBLISHED", source: "USER", fee: "UNKNOWN" } })
    campIds.push(camp.id)
    const review = await prisma.review.create({ data: { campsiteId: camp.id, authorId: U.other, overall: 4, body: "Güzel yerdi, tekrar gelirim.", visitedOn: new Date("2026-07-01"), stayType: "TENT" } })
    const reply = await prisma.reviewReply.create({ data: { reviewId: review.id, authorId: U.actor, body: "Teşekkürler" } })
    const jobs: (() => Promise<unknown>)[] = []
    await notifyUsers(
      {
        type: "REVIEW_REPLY",
        recipientIds: [U.other],
        actorId: U.actor,
        payload: { reviewId: review.id, replyId: reply.id, slug: camp.slug, fromUserId: U.actor },
        throttle: { key: "reviewId", value: review.id },
        email: { subject: "Test Kampı", excerpt: "Teşekkürler", path: `/kamp/${camp.slug}#yorum-baslik` },
      },
      { schedule: (_l, fn) => void jobs.push(fn) },
    )
    const item = (await listNotifications(U.other, 1)).items.find((i) => i.type === "REVIEW_REPLY")!
    expect(item).toMatchObject({ subject: "Test Kampı", removed: false, href: `/kamp/${camp.slug}#yorum-baslik` })
    await prisma.reviewReply.update({ where: { id: reply.id }, data: { status: "DELETED" } })
    expect((await listNotifications(U.other, 1)).items.find((i) => i.type === "REVIEW_REPLY")).toMatchObject({ removed: true, href: null })
  })
})
