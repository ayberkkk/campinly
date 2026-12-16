import "server-only"
import { assertCan, type AuthzUser } from "@/lib/authz"
import { type CampsiteSourceValue, type CampsiteStatusValue } from "@/lib/admin-labels"
import { prisma } from "@/lib/db"
import { Prisma } from "@/lib/generated/prisma/client"
import { forumTags } from "@/lib/services/forum"
import { campsiteTag } from "@/lib/services/campsites"
import { userTag } from "@/lib/services/profile"
import { recomputeCampsiteStats } from "@/lib/services/reviews"
import { campTitle } from "@/lib/ui/display-name"
import { writeAudit } from "./audit"
import { clearCampsiteCaches } from "./campsites"
import { rejectOthersOnOwned } from "./campsite-claims"
import { MergeError } from "./errors"
import { assertFreshCan, recountPhotos } from "./shared"

/**
 * Kamp birleştirme (aşama f, dilim 2; yalnızca admin: `campsite.merge`). TEK transaction: iki kamp satırı id sırasıyla kilitlenir,
 * yorumlar (+ yanıtlar, fotoğraflar, faydalı oyları), kamp yaptım, favoriler, fotoğraflar, forum konusu etiketleri ve eski
 * yönlendirmeler "kalan" kampa taşınır; kaynak kamp MERGED olur (OSM kimliğini korur: içe aktarma onu yeniden yayınlamaz).
 *
 * Aynı yazarın iki kampta da yorumu varsa DAHA YENİ (editedAt ?? createdAt) kalır; kalan kampın satırı (benzersiz anahtar
 * gereği) kazananın içeriğini alır, eski içerik ReviewRevision'a yazılır, kaybeden yorum DELETED olur.
 */

export type MergeSide = {
  id: string
  slug: string
  name: string
  displayName: string
  status: CampsiteStatusValue
  source: CampsiteSourceValue
  province: string | null
  district: string | null
  lat: number | null
  lng: number | null
  ratingAvg: number
  ratingCount: number
  reviewCount: number
  photoCount: number
  stayCount: number
  favoriteCount: number
  topicCount: number
  lockedFields: string[]
  /** Karşılaştırma tablosu için alan → değer (boş = null). */
  fields: Record<string, string | number | boolean | null>
}

export type MergePreview = {
  a: MergeSide
  b: MergeSide
  /** İki kamp arası mesafe (m); konum yoksa null. */
  distanceM: number | null
  /** Birleştirme engeli: yoksa null. same|merged|status. */
  blocked: "same" | "merged" | "status" | null
}

const FILL_FIELDS = [
  "description", "hasWater", "hasElectricity", "hasShower", "hasToilet", "petsAllowed", "tentsAllowed", "caravansAllowed", "nearSea", "forested",
  "fee", "feeNote", "website", "phone", "openingHours", "capacity", "address",
] as const

async function loadSide(id: string): Promise<MergeSide | null> {
  const c = await prisma.campsite.findUnique({
    where: { id },
    include: { province: { select: { name: true } }, district: { select: { name: true } }, _count: { select: { favorites: true, forumTopics: true } } },
  })
  if (!c) return null
  const [loc] = await prisma.$queryRaw<{ lat: number; lng: number }[]>`SELECT ST_Y("location"::geometry) AS lat, ST_X("location"::geometry) AS lng FROM "Campsite" WHERE "id" = ${id} AND "location" IS NOT NULL`
  const fields: MergeSide["fields"] = { kind: c.kind }
  for (const f of ["name", ...FILL_FIELDS] as const) fields[f] = (c as unknown as Record<string, string | number | boolean | null>)[f] ?? null
  return {
    id: c.id,
    slug: c.slug,
    name: c.name,
    displayName: campTitle({ name: c.name, kind: c.kind, district: c.district, province: c.province }).title,
    status: c.status,
    source: c.source,
    province: c.province?.name ?? null,
    district: c.district?.name ?? null,
    lat: loc?.lat ?? null,
    lng: loc?.lng ?? null,
    ratingAvg: c.ratingAvg,
    ratingCount: c.ratingCount,
    reviewCount: c.reviewCount,
    photoCount: c.photoCount,
    stayCount: c.stayCount,
    favoriteCount: c._count.favorites,
    topicCount: c._count.forumTopics,
    lockedFields: c.lockedFields,
    fields,
  }
}

/** Birleştirme kuralı: kalan YAYINDA, birleşen yayında ya da gizli olmalı; MERGED/REJECTED/PENDING hiçbir uçta olamaz. */
export function mergeBlock(keepId: string, dropId: string, keepStatus: string, dropStatus: string): MergePreview["blocked"] {
  if (keepId === dropId) return "same"
  if (keepStatus === "MERGED" || dropStatus === "MERGED") return "merged"
  if (keepStatus !== "PUBLISHED" || (dropStatus !== "PUBLISHED" && dropStatus !== "HIDDEN")) return "status"
  return null
}

/** Yan yana karşılaştırma. Kamplardan biri yoksa null. */
export async function getMergePreview(viewer: AuthzUser, aId: string, bId: string): Promise<MergePreview | null> {
  assertCan(viewer, "campsite.merge")
  const [a, b] = await Promise.all([loadSide(aId), loadSide(bId)])
  if (!a || !b) return null
  let distanceM: number | null = null
  if (a.lat !== null && b.lat !== null && a.lng !== null && b.lng !== null) {
    const [d] = await prisma.$queryRaw<{ d: number }[]>`SELECT ST_Distance(ST_SetSRID(ST_MakePoint(${a.lng}, ${a.lat}), 4326)::geography, ST_SetSRID(ST_MakePoint(${b.lng}, ${b.lat}), 4326)::geography) AS d`
    distanceM = Math.round(d?.d ?? 0)
  }
  return { a, b, distanceM, blocked: mergeBlock(a.id, b.id, a.status, b.status) }
}

export type MergeResult = {
  keptSlug: string
  mergedSlug: string
  moved: { reviews: number; reviewConflicts: number; stays: number; favorites: number; photos: number; topics: number }
  filled: string[]
  tags: string[]
}

const isEmpty = (v: unknown) => v === null || v === undefined || v === "" || v === "UNKNOWN"

export async function mergeCampsites(actor: AuthzUser, input: { keepId: string; dropId: string; fillEmpty?: boolean; ip?: string | null }): Promise<MergeResult> {
  assertCan(actor, "campsite.merge")
  const fillEmpty = input.fillEmpty ?? true
  if (input.keepId === input.dropId) throw new MergeError("same")

  const out = await prisma.$transaction(
    async (tx) => {
      await assertFreshCan(tx, actor, "campsite.merge")
      await tx.$queryRaw`SELECT "id" FROM "Campsite" WHERE "id" = ANY(${[input.keepId, input.dropId]}::text[]) ORDER BY "id" FOR UPDATE`
      const [keep, drop] = await Promise.all([tx.campsite.findUnique({ where: { id: input.keepId } }), tx.campsite.findUnique({ where: { id: input.dropId } })])
      if (!keep || !drop) throw new MergeError("missing")
      const blocked = mergeBlock(keep.id, drop.id, keep.status, drop.status)
      if (blocked) throw new MergeError(blocked)

      const authors = new Set<string>()
      const moved = { reviews: 0, reviewConflicts: 0, stays: 0, favorites: 0, photos: 0, topics: 0 }

      // --- Yorumlar ---
      const dropReviews = await tx.review.findMany({ where: { campsiteId: drop.id, status: { not: "DELETED" } } })
      const keepByAuthor = new Map((await tx.review.findMany({ where: { campsiteId: keep.id } })).map((r) => [r.authorId, r]))
      for (const r of dropReviews) {
        authors.add(r.authorId)
        const k = keepByAuthor.get(r.authorId)
        if (!k) {
          await tx.review.update({ where: { id: r.id }, data: { campsiteId: keep.id } })
          moved.reviews++
          continue
        }
        moved.reviewConflicts++
        const dropWins = k.status === "DELETED" || (r.editedAt ?? r.createdAt).getTime() > (k.editedAt ?? k.createdAt).getTime()
        if (dropWins) {
          if (k.status !== "DELETED") {
            await tx.reviewRevision.create({
              data: { reviewId: k.id, overall: k.overall, cleanliness: k.cleanliness, quiet: k.quiet, safety: k.safety, scenery: k.scenery, access: k.access, body: k.body, visitedOn: k.visitedOn, stayType: k.stayType },
            })
          }
          await tx.review.update({
            where: { id: k.id },
            data: {
              overall: r.overall, cleanliness: r.cleanliness, quiet: r.quiet, safety: r.safety, scenery: r.scenery, access: r.access, body: r.body,
              visitedOn: r.visitedOn, stayType: r.stayType, status: k.status === "HIDDEN" ? "HIDDEN" : r.status, editedAt: r.editedAt ?? r.createdAt,
            },
          })
          // Faydalı oylar kazanan içeriğe aittir (çakışmayanlar taşınır).
          await tx.$executeRaw`UPDATE "ReviewHelpfulVote" v SET "reviewId" = ${k.id} WHERE v."reviewId" = ${r.id} AND NOT EXISTS (SELECT 1 FROM "ReviewHelpfulVote" x WHERE x."reviewId" = ${k.id} AND x."userId" = v."userId")`
          await tx.$executeRaw`UPDATE "Review" SET "helpfulCount" = (SELECT count(*)::int FROM "ReviewHelpfulVote" WHERE "reviewId" = ${k.id}) WHERE "id" = ${k.id}`
        }
        // Yanıtlar ve yoruma bağlı fotoğraflar kalan yoruma taşınır; kaybeden yorum silinir (kayıt kalır).
        await tx.reviewReply.updateMany({ where: { reviewId: r.id }, data: { reviewId: k.id } })
        // Yanıt bildirimleri kazanan yoruma işaret etsin (silinen yorum "kaldırıldı" görünmesin).
        await tx.$executeRaw`UPDATE "Notification" SET "payload" = jsonb_set("payload"::jsonb, '{reviewId}', to_jsonb(${k.id}::text)) WHERE "type" = 'REVIEW_REPLY' AND "payload"->>'reviewId' = ${r.id}`
        await tx.photo.updateMany({ where: { reviewId: r.id }, data: { reviewId: k.id } })
        await tx.review.update({ where: { id: r.id }, data: { status: "DELETED" } })
        if (r.status === "PUBLISHED" && k.status === "PUBLISHED") {
          await tx.user.updateMany({ where: { id: r.authorId, approvedPostCount: { gt: 0 } }, data: { approvedPostCount: { decrement: 1 } } })
        }
      }

      // --- Kamp yaptım / favoriler (anahtar çakışması: kalan kamptakini koru, ötekini sil) ---
      const stayUsers = await tx.campsiteStay.findMany({ where: { campsiteId: drop.id }, select: { userId: true } })
      moved.stays = await tx.$executeRaw`UPDATE "CampsiteStay" s SET "campsiteId" = ${keep.id} WHERE s."campsiteId" = ${drop.id} AND NOT EXISTS (SELECT 1 FROM "CampsiteStay" k WHERE k."campsiteId" = ${keep.id} AND k."userId" = s."userId")`
      await tx.campsiteStay.deleteMany({ where: { campsiteId: drop.id } })
      const favUsers = await tx.favorite.findMany({ where: { campsiteId: drop.id }, select: { userId: true } })
      moved.favorites = await tx.$executeRaw`UPDATE "Favorite" f SET "campsiteId" = ${keep.id} WHERE f."campsiteId" = ${drop.id} AND NOT EXISTS (SELECT 1 FROM "Favorite" k WHERE k."campsiteId" = ${keep.id} AND k."userId" = f."userId" AND k."list" = f."list")`
      await tx.favorite.deleteMany({ where: { campsiteId: drop.id } })
      for (const u of [...stayUsers, ...favUsers]) authors.add(u.userId)

      // --- Fotoğraflar ---
      const photoUploaders = await tx.photo.findMany({ where: { campsiteId: drop.id, uploaderId: { not: null } }, select: { uploaderId: true }, distinct: ["uploaderId"] })
      for (const p of photoUploaders) if (p.uploaderId) authors.add(p.uploaderId)
      moved.photos = (await tx.photo.updateMany({ where: { campsiteId: drop.id }, data: { campsiteId: keep.id } })).count

      // --- Forum konusu etiketleri ---
      const topics = await tx.forumTopic.findMany({ where: { campsiteId: drop.id }, select: { id: true, category: { select: { slug: true } } } })
      moved.topics = (await tx.forumTopic.updateMany({ where: { campsiteId: drop.id }, data: { campsiteId: keep.id } })).count

      // --- Bekleyen bilgi düzeltmeleri ---
      await tx.campsiteEdit.updateMany({ where: { campsiteId: drop.id, status: "PENDING" }, data: { campsiteId: keep.id } })

      // --- İşletme sahipliği ve başvurular ---
      // Kalanın sahibi yoksa birleşenin sahibi ve onaylı başvurusu taşınır; ikisinin de sahibi varsa kalanınki kalır, öteki onaylı başvuru REVOKED.
      let keepOwnerId = keep.ownerId
      if (drop.ownerId) {
        if (!keepOwnerId) {
          keepOwnerId = drop.ownerId
          await tx.campsiteClaim.updateMany({ where: { campsiteId: drop.id, status: "APPROVED", userId: drop.ownerId }, data: { campsiteId: keep.id } })
        }
        await tx.campsiteClaim.updateMany({ where: { campsiteId: drop.id, status: "APPROVED" }, data: { status: "REVOKED", reviewedById: actor.id, reviewedAt: new Date() } })
        await tx.campsite.update({ where: { id: drop.id }, data: { ownerId: null } })
        if (keepOwnerId !== keep.ownerId) await tx.campsite.update({ where: { id: keep.id }, data: { ownerId: keepOwnerId } })
      }
      // Bekleyen başvurular kalan kampa taşınır (aynı üyenin kalandaki bekleyeni varsa mükerrer olan silinir).
      const keepPendingUsers = new Set((await tx.campsiteClaim.findMany({ where: { campsiteId: keep.id, status: "PENDING" }, select: { userId: true } })).map((c) => c.userId))
      const dropPending = await tx.campsiteClaim.findMany({ where: { campsiteId: drop.id, status: "PENDING" }, select: { id: true, userId: true } })
      const dupes = dropPending.filter((c) => keepPendingUsers.has(c.userId)).map((c) => c.id)
      if (dupes.length) await tx.campsiteClaim.deleteMany({ where: { id: { in: dupes } } })
      await tx.campsiteClaim.updateMany({ where: { campsiteId: drop.id, status: "PENDING" }, data: { campsiteId: keep.id } })
      // Kalan sahipliyse bekleyenler düşer (other_approved).
      if (keepOwnerId) await rejectOthersOnOwned(tx, keep.id, actor.id)

      // --- Boş alanları doldur (kilitli alanlar ezilmez) ---
      const filled: string[] = []
      const fill: Record<string, unknown> = {}
      if (fillEmpty) {
        for (const f of FILL_FIELDS) {
          const kv = (keep as unknown as Record<string, unknown>)[f]
          const dv = (drop as unknown as Record<string, unknown>)[f]
          if (!keep.lockedFields.includes(f) && isEmpty(kv) && !isEmpty(dv)) {
            fill[f] = dv
            filled.push(f)
          }
        }
      }
      const coverFromDrop = !keep.coverPhotoId && drop.coverPhotoId ? drop.coverPhotoId : null

      // --- Yönlendirmeler ve kaynak kamp ---
      await tx.campsiteRedirect.updateMany({ where: { campsiteId: drop.id }, data: { campsiteId: keep.id } })
      await tx.campsiteRedirect.upsert({ where: { oldSlug: drop.slug }, create: { oldSlug: drop.slug, campsiteId: keep.id }, update: { campsiteId: keep.id } })
      await tx.campsite.updateMany({ where: { mergedIntoId: drop.id }, data: { mergedIntoId: keep.id } })
      await tx.campsite.update({ where: { id: drop.id }, data: { status: "MERGED", mergedIntoId: keep.id, coverPhotoId: null } })
      // Doldurulan alanlar ve devralınan kapak kilitlenir: sonraki OSM içe aktarma birleştirmeyi geri almasın.
      const newLocks = [...filled, ...(coverFromDrop ? ["coverPhotoId"] : [])]
      await tx.campsite.update({
        where: { id: keep.id },
        data: { ...(fill as Prisma.CampsiteUncheckedUpdateInput), ...(coverFromDrop ? { coverPhotoId: coverFromDrop } : {}), lockedFields: [...new Set([...keep.lockedFields, ...newLocks])] },
      })

      // --- Sayaçlar ve puanlar yeniden hesaplanır ---
      for (const id of [keep.id, drop.id]) {
        await recomputeCampsiteStats(tx, id)
        await recountPhotos(tx, id)
        await tx.$executeRaw`UPDATE "Campsite" SET "stayCount" = (SELECT count(*)::int FROM "CampsiteStay" WHERE "campsiteId" = ${id}) WHERE "id" = ${id}`
      }

      await writeAudit(tx, {
        actorId: actor.id,
        action: "campsite.merge",
        targetType: "CAMPSITE",
        targetId: keep.id,
        metadata: {
          dropId: drop.id,
          mergedReviews: moved.reviews + moved.reviewConflicts,
          reviewConflicts: moved.reviewConflicts,
          mergedPhotos: moved.photos,
          stays: moved.stays,
          favorites: moved.favorites,
          topics: moved.topics,
          fillEmpty,
          filled: filled.join(",") || null,
        },
        ip: input.ip,
      })
      return { keep, drop, moved, filled, topics, authors: [...authors] }
    },
    { timeout: 60_000, maxWait: 10_000 },
  )

  clearCampsiteCaches()
  const tags = new Set<string>([campsiteTag(out.keep.slug), campsiteTag(out.drop.slug), ...out.authors.map(userTag)])
  if (out.topics.length) tags.add(forumTags.index)
  for (const t of out.topics) {
    tags.add(forumTags.topic(t.id))
    tags.add(forumTags.category(t.category.slug))
  }
  return { keptSlug: out.keep.slug, mergedSlug: out.drop.slug, moved: out.moved, filled: out.filled, tags: [...tags] }
}
