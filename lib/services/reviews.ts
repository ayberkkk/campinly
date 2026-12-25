import { lockPublishedCampsite } from "@/lib/services/campsite-lock"
import "server-only"

import type { Prisma } from "@/lib/generated/prisma/client"
import { prisma } from "@/lib/db"
import { evaluateBadges } from "@/lib/services/badges"
import { parseVisitMonth, SUB_RATINGS, type ReviewInput } from "@/lib/validation/review"

type Tx = Prisma.TransactionClient

const round2 = (n: number | null | undefined) => (n == null ? null : Math.round(n * 100) / 100)

/** Kampın puan özetlerini yayındaki yorumlardan yeniden hesaplar (tek doğruluk kaynağı yorumlar). */
export async function recomputeCampsiteStats(tx: Tx, campsiteId: string): Promise<void> {
  const agg = await tx.review.aggregate({
    where: { campsiteId, status: "PUBLISHED" },
    _avg: { overall: true, cleanliness: true, quiet: true, safety: true, scenery: true, access: true },
    _count: { _all: true },
  })
  const count = agg._count._all
  const subs = Object.fromEntries(SUB_RATINGS.map(({ key }) => [key, round2(agg._avg[key])]))
  const hasSubs = Object.values(subs).some((v) => v !== null)
  await tx.campsite.update({
    where: { id: campsiteId },
    data: {
      ratingAvg: count ? (round2(agg._avg.overall) ?? 0) : 0,
      ratingCount: count,
      reviewCount: count,
      subRatingAvgs: hasSubs ? subs : (null as unknown as Prisma.InputJsonValue),
    },
  })
}

export type OwnReview = {
  id: string
  overall: number
  cleanliness: number | null
  quiet: number | null
  safety: number | null
  scenery: number | null
  access: number | null
  body: string
  visitedMonth: string // YYYY-MM
  stayType: ReviewInput["stayType"]
}

export async function getOwnReview(campsiteId: string, userId: string): Promise<OwnReview | null> {
  const r = await prisma.review.findUnique({ where: { campsiteId_authorId: { campsiteId, authorId: userId } } })
  if (!r || r.status === "DELETED") return null
  return {
    id: r.id,
    overall: r.overall,
    cleanliness: r.cleanliness,
    quiet: r.quiet,
    safety: r.safety,
    scenery: r.scenery,
    access: r.access,
    body: r.body,
    visitedMonth: r.visitedOn.toISOString().slice(0, 7),
    stayType: r.stayType,
  }
}

/** Yazılı yorum boş metinle (yalnızca puanla) ezilemez: eski sekme, hızlı kutu ya da tam form fark etmez. */
export class WrittenReviewError extends Error {
  constructor() {
    super("Bu kampa zaten yazılı bir yorumun var; boş gönderilemez.")
  }
}

export type SaveResult = { created: boolean; reviewId: string }

/** Kullanıcının kampa tek yorumu olur: varsa düzenler (eski hâl ReviewRevision'a), yoksa oluşturur. */
export async function saveReview(args: { campsiteId: string; userId: string; input: ReviewInput }): Promise<SaveResult> {
  const { campsiteId, userId, input } = args
  const visitedOn = parseVisitMonth(input.visitedOn)
  if (!visitedOn) throw new Error("invalid visitedOn")
  const data = {
    overall: input.overall,
    cleanliness: input.cleanliness ?? null,
    quiet: input.quiet ?? null,
    safety: input.safety ?? null,
    scenery: input.scenery ?? null,
    access: input.access ?? null,
    body: input.body,
    visitedOn,
    stayType: input.stayType,
  }
  const result = await prisma.$transaction(async (tx) => {
    await lockPublishedCampsite(tx, campsiteId)
    // Satır kilidi: eşzamanlı iki düzenlemede aşağıdaki "yazılı yorum" denetimi güncel metni görsün.
    await tx.$queryRaw`SELECT "id" FROM "Review" WHERE "campsiteId" = ${campsiteId} AND "authorId" = ${userId} FOR UPDATE`
    const existing = await tx.review.findUnique({ where: { campsiteId_authorId: { campsiteId, authorId: userId } } })
    if (existing && existing.status !== "DELETED" && existing.body !== "" && data.body === "") throw new WrittenReviewError()
    let reviewId: string
    let created = false
    if (existing) {
      if (existing.status !== "DELETED") {
        await tx.reviewRevision.create({
          data: {
            reviewId: existing.id,
            overall: existing.overall,
            cleanliness: existing.cleanliness,
            quiet: existing.quiet,
            safety: existing.safety,
            scenery: existing.scenery,
            access: existing.access,
            body: existing.body,
            visitedOn: existing.visitedOn,
            stayType: existing.stayType,
          },
        })
      }
      // Moderatörün gizlediği yorum düzenlemeyle geri yayına alınmaz.
      const status = existing.status === "HIDDEN" ? "HIDDEN" : "PUBLISHED"
      await tx.review.update({ where: { id: existing.id }, data: { ...data, status, editedAt: new Date() } })
      reviewId = existing.id
      if (existing.status === "DELETED") created = true
    } else {
      const r = await tx.review.create({ data: { ...data, campsiteId, authorId: userId } })
      reviewId = r.id
      created = true
    }
    if (created) await tx.user.update({ where: { id: userId }, data: { approvedPostCount: { increment: 1 } } })
    await recomputeCampsiteStats(tx, campsiteId)
    // Yalnızca puana sonradan metin eklemek de "ilk yorum"dur: rozetler yeniden değerlendirilmeli.
    const firstText = data.body !== "" && existing?.body === ""
    return { created, reviewId, firstText }
  })
  // Yeni (ya da silinmişten dönen) yorum ya da ilk kez eklenen metin: rozetleri değerlendir (hata vermez). Çağıran updateTag("user:<id>") yapar.
  if (result.created || result.firstText) await evaluateBadges(userId)
  return { created: result.created, reviewId: result.reviewId }
}

/** Yumuşak silme (DELETED); puanlar yeniden hesaplanır. */
export async function deleteReview(reviewId: string): Promise<{ campsiteId: string; slug: string; ownerId: string } | null> {
  return prisma.$transaction(async (tx) => {
    const r = await tx.review.findUnique({ where: { id: reviewId }, include: { campsite: { select: { slug: true } } } })
    if (!r || r.status === "DELETED") return null
    await tx.review.update({ where: { id: reviewId }, data: { status: "DELETED" } })
    if (r.status === "PUBLISHED") {
      await tx.user.updateMany({ where: { id: r.authorId, approvedPostCount: { gt: 0 } }, data: { approvedPostCount: { decrement: 1 } } })
    }
    await recomputeCampsiteStats(tx, r.campsiteId)
    return { campsiteId: r.campsiteId, slug: r.campsite.slug, ownerId: r.authorId }
  })
}
