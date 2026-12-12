import "server-only"
import { assertCan, type AuthzUser } from "@/lib/authz"
import { PHOTO_REJECT_REASONS, type PhotoRejectReason } from "@/lib/admin-labels"
import { prisma } from "@/lib/db"
import type { Prisma } from "@/lib/generated/prisma/client"
import { campsiteTag } from "@/lib/services/campsites"
import { evaluateBadges } from "@/lib/services/badges"
import type { PhotoRejectedPayload } from "@/lib/services/notifications"
import { topicWriteTags } from "@/lib/services/forum"
import { DRAFT_PHOTO_WHERE } from "@/lib/services/forum-photos"
import { userTag } from "@/lib/services/profile"
import { deleteObject } from "@/lib/storage/s3"
import { publicUrl } from "@/lib/storage/url"
import { writeAudit } from "./audit"
import { assertFreshCan, assertOneOf, CAMP_NAME_SELECT, campDisplayName, photoStorageKeys, recountPhotos } from "./shared"

/**
 * Fotoğraf onay kuyruğu (aşama f, dilim 1). Yeni üyelerin (approvedPostCount < eşik) fotoğrafları PENDING gelir.
 * Onay: PUBLISHED + kamp `photoCount` yeniden sayılır + yükleyenin approvedPostCount +1 + `evaluateBadges`.
 * KAPAK KURALI (mevcut, korunur): `Campsite.coverPhotoId` yalnızca resmî/yönetici seçimidir; yoksa en yeni YAYINDAKİ üye
 * fotoğrafı kapak sayılır (lib/services/campsites.ts COVER_LATERAL). Bu yüzden onayda kapak ATANMAZ.
 * Red: DELETED + depo nesneleri silinir + yükleyene PHOTO_REJECTED bildirimi (tercihten bağımsız).
 * BİLİNÇLİ: hedef ROL kısıtı yok (içerik eylemi kişiye değil içeriğe uygulanır); aktör her transaction'da canlı DB durumuyla doğrulanır.
 * Her fotoğraf kendi transaction'ında işlenir; toplu işlemde biri başarısız/atlanmışsa diğerleri etkilenmez.
 */

export const PENDING_PHOTO_PAGE_SIZE = 24

export type PendingPhoto = {
  id: string
  /** 320 px (ızgara) ve 1600 px (büyük önizleme) görsel adresleri. */
  thumbUrl: string
  largeUrl: string
  width: number
  height: number
  caption: string | null
  createdAt: string
  campsite: { id: string; slug: string; name: string; province: string | null } | null
  /** Forum iletisine eklenen fotoğraf: konu başlığı ve adresi. */
  topic: { title: string; href: string } | null
  uploader: { id: string; username: string; displayName: string } | null
}

export type PendingPhotoPage = { items: PendingPhoto[]; total: number; page: number; pageCount: number; pageSize: number }

/** En eski önce. Yükleyen silinmişse "Silinmiş üye". */
export async function listPendingPhotos(viewer: AuthzUser, page = 1): Promise<PendingPhotoPage> {
  assertCan(viewer, "content.hide")
  // Gönderilmemiş forum taslakları kuyruğa girmez.
  const where = { status: "PENDING" as const, source: "USER" as const, NOT: DRAFT_PHOTO_WHERE }
  const total = await prisma.photo.count({ where })
  const pageCount = Math.max(Math.ceil(total / PENDING_PHOTO_PAGE_SIZE), 1)
  const p = Math.min(Math.max(Math.trunc(page) || 1, 1), pageCount)
  const rows = await prisma.photo.findMany({
    where,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    skip: (p - 1) * PENDING_PHOTO_PAGE_SIZE,
    take: PENDING_PHOTO_PAGE_SIZE,
    select: {
      id: true,
      width: true,
      height: true,
      caption: true,
      createdAt: true,
      storageKey: true,
      variants: true,
      campsite: { select: { id: true, slug: true, ...CAMP_NAME_SELECT } },
      forumPost: { select: { id: true, topic: { select: { id: true, title: true, slug: true, category: { select: { slug: true } } } } } },
      uploader: { select: { id: true, username: true, displayName: true, status: true } },
    },
  })
  const items = rows.map((r): PendingPhoto => {
    const v = (r.variants ?? {}) as Record<string, string>
    return {
      id: r.id,
      thumbUrl: publicUrl(v["320"] ?? v["800"] ?? r.storageKey),
      largeUrl: publicUrl(v["1600"] ?? v["800"] ?? r.storageKey),
      width: r.width,
      height: r.height,
      caption: r.caption,
      createdAt: r.createdAt.toISOString(),
      campsite: r.campsite ? { id: r.campsite.id, slug: r.campsite.slug, name: campDisplayName(r.campsite), province: r.campsite.province?.name ?? null } : null,
      topic: r.forumPost ? { title: r.forumPost.topic.title, href: `/admin/forum/${r.forumPost.topic.id}` } : null,
      uploader: r.uploader ? { id: r.uploader.id, username: r.uploader.username, displayName: r.uploader.status === "DELETED" ? "Silinmiş üye" : r.uploader.displayName } : null,
    }
  })
  return { items, total, page: p, pageCount, pageSize: PENDING_PHOTO_PAGE_SIZE }
}

export type BulkPhotoResult = {
  /** İşlenen fotoğraf kimlikleri. */
  done: string[]
  /** Atlananlar: yok, ya da artık PENDING değil (başka moderatör işlemiş). */
  skipped: { id: string; reason: "not_found" | "not_pending" }[]
  tags: string[]
}

export async function approvePhotos(actor: AuthzUser, ids: string[], opts: { ip?: string | null } = {}): Promise<BulkPhotoResult> {
  assertCan(actor, "content.hide")
  const out: BulkPhotoResult = { done: [], skipped: [], tags: [] }
  const tags = new Set<string>()
  const uploaders = new Set<string>()
  for (const id of [...new Set(ids)]) {
    const res = await prisma.$transaction(async (tx) => {
      await assertFreshCan(tx, actor, "content.hide")
      await tx.$queryRaw`SELECT "id" FROM "Photo" WHERE "id" = ${id} FOR UPDATE`
      const p = await tx.photo.findUnique({ where: { id }, select: { status: true, uploaderId: true, campsiteId: true, campsite: { select: { slug: true } }, forumPost: { select: { topic: { select: { id: true, title: true, slug: true, category: { select: { slug: true } } } } } } } })
      // Gönderilmemiş forum taslağı kuyrukta yoktur; kimliğiyle de işlenemez.
      if (!p || (await tx.photo.count({ where: { AND: [DRAFT_PHOTO_WHERE, { id }] } })) > 0) return "not_found" as const
      if (p.status !== "PENDING") return "not_pending" as const
      if (p.campsiteId) await tx.$queryRaw`SELECT "id" FROM "Campsite" WHERE "id" = ${p.campsiteId} FOR UPDATE`
      await tx.photo.update({ where: { id }, data: { status: "PUBLISHED" } })
      if (p.campsiteId) await recountPhotos(tx, p.campsiteId)
      if (p.uploaderId) await tx.user.updateMany({ where: { id: p.uploaderId, status: { not: "DELETED" } }, data: { approvedPostCount: { increment: 1 } } })
      await writeAudit(tx, { actorId: actor.id, action: "photo.approve", targetType: "PHOTO", targetId: id, metadata: { targetUserId: p.uploaderId, campsiteId: p.campsiteId }, ip: opts.ip })
      return { uploaderId: p.uploaderId, slug: p.campsite?.slug ?? null, topic: p.forumPost?.topic ?? null }
    })
    if (typeof res === "string") {
      out.skipped.push({ id, reason: res })
      continue
    }
    out.done.push(id)
    if (res.slug) tags.add(campsiteTag(res.slug))
    if (res.topic) for (const t of topicWriteTags({ id: res.topic.id, categorySlug: res.topic.category.slug })) tags.add(t)
    if (res.uploaderId) {
      uploaders.add(res.uploaderId)
      tags.add(userTag(res.uploaderId))
    }
  }
  // Rozet değerlendirmesi (hata vermez): PHOTOGRAPHER yalnızca yayındaki fotoğrafları sayar.
  for (const u of uploaders) await evaluateBadges(u)
  out.tags = [...tags]
  return out
}

export async function rejectPhotos(actor: AuthzUser, ids: string[], reason: PhotoRejectReason, opts: { ip?: string | null } = {}): Promise<BulkPhotoResult> {
  assertOneOf(reason, PHOTO_REJECT_REASONS)
  assertCan(actor, "content.hide")
  const out: BulkPhotoResult = { done: [], skipped: [], tags: [] }
  const tags = new Set<string>()
  const keys: string[] = []
  for (const id of [...new Set(ids)]) {
    const res = await prisma.$transaction(async (tx) => {
      await assertFreshCan(tx, actor, "content.hide")
      await tx.$queryRaw`SELECT "id" FROM "Photo" WHERE "id" = ${id} FOR UPDATE`
      const p = await tx.photo.findUnique({
        where: { id },
        select: { status: true, uploaderId: true, campsiteId: true, storageKey: true, variants: true, campsite: { select: { slug: true, ...CAMP_NAME_SELECT } }, uploader: { select: { status: true } }, forumPost: { select: { topic: { select: { id: true, title: true, slug: true, category: { select: { slug: true } } } } } } },
      })
      // Gönderilmemiş forum taslağı kuyrukta yoktur; kimliğiyle de işlenemez.
      if (!p || (await tx.photo.count({ where: { AND: [DRAFT_PHOTO_WHERE, { id }] } })) > 0) return "not_found" as const
      if (p.status !== "PENDING") return "not_pending" as const
      await tx.photo.update({ where: { id }, data: { status: "DELETED" } })
      if (p.campsiteId) await tx.campsite.updateMany({ where: { id: p.campsiteId, coverPhotoId: id }, data: { coverPhotoId: null } })
      const topic = p.forumPost?.topic ?? null
      const payload: PhotoRejectedPayload | null = p.campsite
        ? { campsiteSlug: p.campsite.slug, campsiteName: campDisplayName(p.campsite), reason }
        : topic
          ? { topicPath: `/forum/${topic.category.slug}/${topic.slug}`, topicTitle: topic.title, reason }
          : null
      if (p.uploaderId && payload && p.uploader && p.uploader.status !== "DELETED") {
        await tx.notification.create({ data: { userId: p.uploaderId, type: "PHOTO_REJECTED", payload: payload as unknown as Prisma.InputJsonObject } })
      }
      await writeAudit(tx, { actorId: actor.id, action: "photo.reject", targetType: "PHOTO", targetId: id, metadata: { targetUserId: p.uploaderId, campsiteId: p.campsiteId, photoReason: reason }, ip: opts.ip })
      return { uploaderId: p.uploaderId, slug: p.campsite?.slug ?? null, topic, storage: photoStorageKeys(p) }
    })
    if (typeof res === "string") {
      out.skipped.push({ id, reason: res })
      continue
    }
    out.done.push(id)
    keys.push(...res.storage)
    if (res.slug) tags.add(campsiteTag(res.slug))
    if (res.topic) for (const t of topicWriteTags({ id: res.topic.id, categorySlug: res.topic.category.slug })) tags.add(t)
    if (res.uploaderId) tags.add(userTag(res.uploaderId))
  }
  if (keys.length) {
    const settled = await Promise.allSettled(keys.map((k) => deleteObject(k)))
    const failed = settled.filter((s) => s.status === "rejected").length
    if (failed) console.error(`[photos-review] ${failed}/${settled.length} depo nesnesi silinemedi`)
  }
  out.tags = [...tags]
  return out
}
