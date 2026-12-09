/** Entegrasyon testi: seed edilmiş dev DB gerekir. Kendi kamp/kullanıcılarını oluşturup temizler. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { loadCampsiteBySlug } from "./campsites"
import {
  createReply,
  createReport,
  deleteReply,
  findPublishedReply,
  findPublishedReview,
  getViewerHelpful,
  reportTargetAuthor,
  SelfVoteError,
  setHelpful,
} from "./review-social"
import { saveReview } from "./reviews"

const tag = `rstest-${Date.now()}`
let campsiteId = ""
let reviewId = ""
const userIds: string[] = []

beforeAll(async () => {
  campsiteId = (await prisma.campsite.create({ data: { slug: tag, name: tag, kind: "CAMP_SITE", status: "PUBLISHED", source: "USER", fee: "UNKNOWN" } })).id
  await prisma.$executeRaw`UPDATE "Campsite" SET "location" = ST_SetSRID(ST_MakePoint(30.5, 36.8), 4326)::geography WHERE "id" = ${campsiteId}`
  for (const n of ["a", "b", "c"]) {
    const u = await prisma.user.create({ data: { email: `${tag}-${n}@test.local`, username: `rs${Date.now().toString(36)}${n}`, displayName: `Test ${n}`, emailVerified: new Date() } })
    userIds.push(u.id)
  }
  const saved = await saveReview({
    campsiteId,
    userId: userIds[0],
    input: { overall: 4, body: "Sakin, temiz ve gölgeli bir alan; tavsiye ederim.", visitedOn: "2026-07", stayType: "TENT" },
  })
  reviewId = saved.reviewId
})

afterAll(async () => {
  await prisma.report.deleteMany({ where: { reporterId: { in: userIds } } })
  await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } })
  await prisma.review.deleteMany({ where: { campsiteId } })
  await prisma.campsite.deleteMany({ where: { id: campsiteId } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
  await prisma.$disconnect()
})

describe("faydalı oyu", () => {
  it("tekrarlanabilir, sayacı doğru tutar; kendi yorumuna oy verilemez", async () => {
    const review = (await findPublishedReview(reviewId))!
    expect(review.slug).toBe(tag)
    expect(await setHelpful(userIds[1], review, true)).toBe(1)
    expect(await setHelpful(userIds[1], review, true)).toBe(1)
    expect(await setHelpful(userIds[2], review, true)).toBe(2)
    expect(await setHelpful(userIds[1], review, false)).toBe(1)
    expect((await prisma.review.findUniqueOrThrow({ where: { id: reviewId } })).helpfulCount).toBe(1)
    // eşzamanlı oylar sayacı bozmamalı
    await Promise.all([setHelpful(userIds[1], review, true), setHelpful(userIds[2], review, false), setHelpful(userIds[1], review, true)])
    expect((await prisma.review.findUniqueOrThrow({ where: { id: reviewId } })).helpfulCount).toBe(1)
    await setHelpful(userIds[2], review, true)
    await setHelpful(userIds[1], review, false)
    expect([...(await getViewerHelpful(userIds[2], [reviewId, "yok"]))]).toEqual([reviewId])
    expect((await getViewerHelpful(userIds[1], [reviewId])).size).toBe(0)
    await expect(setHelpful(userIds[0], review, true)).rejects.toBeInstanceOf(SelfVoteError)
  })
})

describe("yanıtlar", () => {
  it("başkasının yanıtı yorum sahibine bildirim düşürür, kendi yanıtı düşürmez", async () => {
    const review = (await findPublishedReview(reviewId))!
    const before = await prisma.notification.count({ where: { userId: userIds[0] } })
    const replyId = await createReply(userIds[1], review, "Ben de oradaydım, katılıyorum.")
    await createReply(userIds[0], review, "Teşekkürler!")
    const notes = await prisma.notification.findMany({ where: { userId: userIds[0] } })
    expect(notes.length).toBe(before + 1)
    expect(notes.at(-1)).toMatchObject({ type: "REVIEW_REPLY", payload: { reviewId, replyId, slug: tag, fromUserId: userIds[1] } })
  })

  it("kamp detayında yayındaki yanıtlar eskiden yeniye görünür; silinen düşer", async () => {
    const found = await loadCampsiteBySlug(tag)
    expect(found.type).toBe("found")
    if (found.type !== "found") return
    const r = found.campsite.recentReviews.find((x) => x.id === reviewId)!
    expect(r.replies.map((x) => x.body)).toEqual(["Ben de oradaydım, katılıyorum.", "Teşekkürler!"])
    expect(r.replyCount).toBe(2)
    expect(r.authorId).toBe(userIds[0])

    await deleteReply(r.replies[0], userIds[2]) // başkası (moderatör rolü action katmanında denetlenir) → denetim kaydı
    expect(await prisma.auditLog.count({ where: { action: "review_reply.delete", targetId: r.replies[0].id, actorId: userIds[2] } })).toBe(1)
    expect(await findPublishedReply(r.replies[0].id)).toBeNull()
    const again = await loadCampsiteBySlug(tag)
    if (again.type !== "found") throw new Error("bulunamadı")
    expect(again.campsite.recentReviews[0].replies.map((x) => x.body)).toEqual(["Teşekkürler!"])
    expect(again.campsite.recentReviews[0].replyCount).toBe(1)
  })
})

describe("şikâyet", () => {
  it("aynı üye aynı hedefe açık şikâyet varken ikinci kayıt açmaz", async () => {
    const input = { targetType: "REVIEW" as const, targetId: reviewId, reason: "SPAM" as const }
    expect(await reportTargetAuthor(input)).toBe(userIds[0])
    expect(await createReport(userIds[1], input)).toBe("created")
    expect(await createReport(userIds[1], { ...input, reason: "HAKARET" })).toBe("duplicate")
    expect(await createReport(userIds[2], input)).toBe("created")
    expect(await prisma.report.count({ where: { targetId: reviewId } })).toBe(2)
    // eşzamanlı aynı şikâyet: tekil indeks ikinciyi "duplicate" yapar
    const results = await Promise.all([createReport(userIds[0], input), createReport(userIds[0], input)])
    expect(results.sort()).toEqual(["created", "duplicate"])
  })

  it("forum konusu ve iletisinin yazarı bulunur; gizlenince/silinince null", async () => {
    const cat = await prisma.forumCategory.findFirstOrThrow({ select: { id: true } })
    const topic = await prisma.forumTopic.create({ data: { categoryId: cat.id, authorId: userIds[0], title: tag, slug: tag, postCount: 1 } })
    const post = await prisma.forumPost.create({ data: { topicId: topic.id, authorId: userIds[1], body: "merhaba dünya", isFirstPost: true } })
    try {
      expect(await reportTargetAuthor({ targetType: "FORUM_TOPIC", targetId: topic.id })).toBe(userIds[0])
      expect(await reportTargetAuthor({ targetType: "FORUM_POST", targetId: post.id })).toBe(userIds[1])
      expect(await reportTargetAuthor({ targetType: "FORUM_POST", targetId: topic.id })).toBeNull()
      await prisma.forumPost.update({ where: { id: post.id }, data: { status: "DELETED" } })
      expect(await reportTargetAuthor({ targetType: "FORUM_POST", targetId: post.id })).toBeNull()
      await prisma.forumTopic.update({ where: { id: topic.id }, data: { status: "HIDDEN" } })
      expect(await reportTargetAuthor({ targetType: "FORUM_TOPIC", targetId: topic.id })).toBeNull()
    } finally {
      await prisma.forumTopic.delete({ where: { id: topic.id } })
    }
  })

  it("gizlenen içerik şikâyet edilemez", async () => {
    await prisma.review.update({ where: { id: reviewId }, data: { status: "HIDDEN" } })
    expect(await reportTargetAuthor({ targetType: "REVIEW", targetId: reviewId })).toBeNull()
    expect(await findPublishedReview(reviewId)).toBeNull()
    await prisma.review.update({ where: { id: reviewId }, data: { status: "PUBLISHED" } })
  })
})
