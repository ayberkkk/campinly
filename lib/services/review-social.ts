/**
 * Yorumların sosyal katmanı: faydalı oyu, yanıtlar, şikâyet.
 * Yetki (can()) ve hız sınırı action katmanında; burada veri tutarlılığı.
 */
import { prisma } from "@/lib/db"
import { Prisma } from "@/lib/generated/prisma/client"
import type { ReportInput } from "@/lib/validation/social"

export type ReviewRef = { id: string; authorId: string; campsiteId: string; slug: string }

/** Yalnızca YAYINDAKİ bir kamptaki YAYINDAKİ yorum. */
export async function findPublishedReview(reviewId: string): Promise<ReviewRef | null> {
  const r = await prisma.review.findFirst({
    where: { id: reviewId, status: "PUBLISHED", campsite: { status: "PUBLISHED" } },
    select: { id: true, authorId: true, campsiteId: true, campsite: { select: { slug: true } } },
  })
  return r ? { id: r.id, authorId: r.authorId, campsiteId: r.campsiteId, slug: r.campsite.slug } : null
}

export class SelfVoteError extends Error {}

/** Faydalı oyu aç/kapat; helpfulCount'u aynı işlemde yeniden sayar. Kendi yorumuna oy verilemez. */
export async function setHelpful(userId: string, review: Pick<ReviewRef, "id" | "authorId">, on: boolean): Promise<number> {
  if (review.authorId === userId) throw new SelfVoteError()
  return prisma.$transaction(async (tx) => {
    // Eşzamanlı oylar birbirinin satırını görmeden saymasın: yorum satırını kilitle (READ COMMITTED)
    await tx.$queryRaw`SELECT "id" FROM "Review" WHERE "id" = ${review.id} FOR UPDATE`
    const key = { reviewId: review.id, userId }
    if (on) await tx.reviewHelpfulVote.upsert({ where: { reviewId_userId: key }, create: key, update: {} })
    else await tx.reviewHelpfulVote.deleteMany({ where: key })
    const helpfulCount = await tx.reviewHelpfulVote.count({ where: { reviewId: review.id } })
    await tx.review.update({ where: { id: review.id }, data: { helpfulCount } })
    return helpfulCount
  })
}

/** Yanıt ekler; yorum sahibi başkasıysa ona bildirim düşer. */
export async function createReply(userId: string, review: ReviewRef, body: string): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const reply = await tx.reviewReply.create({ data: { reviewId: review.id, authorId: userId, body }, select: { id: true } })
    if (review.authorId !== userId) {
      await tx.notification.create({
        data: { userId: review.authorId, type: "REVIEW_REPLY", payload: { reviewId: review.id, replyId: reply.id, slug: review.slug, fromUserId: userId } },
      })
    }
    return reply.id
  })
}

export type ReplyRef = { id: string; authorId: string; reviewId: string; slug: string }

export async function findPublishedReply(replyId: string): Promise<ReplyRef | null> {
  const r = await prisma.reviewReply.findFirst({
    where: { id: replyId, status: "PUBLISHED", review: { status: "PUBLISHED", campsite: { status: "PUBLISHED" } } },
    select: { id: true, authorId: true, reviewId: true, review: { select: { campsite: { select: { slug: true } } } } },
  })
  return r ? { id: r.id, authorId: r.authorId, reviewId: r.reviewId, slug: r.review.campsite.slug } : null
}

/** Yumuşak silme: kayıt kalır (şikâyet/denetim için), yayından düşer. Başkasının yanıtını silen moderatör denetim kaydına yazılır. */
export async function deleteReply(reply: Pick<ReplyRef, "id" | "authorId">, actorId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.reviewReply.update({ where: { id: reply.id }, data: { status: "DELETED" } })
    if (actorId !== reply.authorId) {
      await tx.auditLog.create({ data: { actorId, action: "review_reply.delete", targetType: "REVIEW_REPLY", targetId: reply.id, metadata: { authorId: reply.authorId } } })
    }
  })
}

export type ReportResult = "created" | "duplicate"

/**
 * Aynı üye aynı hedefi, açık bir şikâyeti varken tekrar şikâyet edemez (tek kayıt).
 * Eşzamanlı gönderimleri kısmi tekil indeks yakalar (Report_open_unique, yalnızca status = OPEN).
 */
export async function createReport(reporterId: string, input: ReportInput): Promise<ReportResult> {
  const open = await prisma.report.findFirst({
    where: { reporterId, targetType: input.targetType, targetId: input.targetId, status: "OPEN" },
    select: { id: true },
  })
  if (open) return "duplicate"
  try {
    await prisma.report.create({
      data: { reporterId, targetType: input.targetType, targetId: input.targetId, reason: input.reason, note: input.note || null },
    })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return "duplicate"
    throw err
  }
  return "created"
}

/** Şikâyet hedefinin yazarı; hedef yoksa ya da görünür değilse (gizli/silinmiş) null. */
export async function reportTargetAuthor(input: Pick<ReportInput, "targetType" | "targetId">): Promise<string | null> {
  switch (input.targetType) {
    case "REVIEW":
      return (await findPublishedReview(input.targetId))?.authorId ?? null
    case "REVIEW_REPLY":
      return (await findPublishedReply(input.targetId))?.authorId ?? null
    case "FORUM_TOPIC":
      return (await prisma.forumTopic.findFirst({ where: { id: input.targetId, status: "PUBLISHED" }, select: { authorId: true } }))?.authorId ?? null
    case "FORUM_POST":
      return (
        (await prisma.forumPost.findFirst({ where: { id: input.targetId, status: "PUBLISHED", topic: { status: "PUBLISHED" } }, select: { authorId: true } }))?.authorId ?? null
      )
  }
}

/** Sayfadaki yorumlar için oturum sahibinin faydalı oyları (tek sorgu). */
export async function getViewerHelpful(userId: string, reviewIds: string[]): Promise<Set<string>> {
  if (reviewIds.length === 0) return new Set()
  const rows = await prisma.reviewHelpfulVote.findMany({ where: { userId, reviewId: { in: reviewIds } }, select: { reviewId: true } })
  return new Set(rows.map((r) => r.reviewId))
}
