import "server-only"

import { prisma } from "@/lib/db"
import { evaluateBadges } from "@/lib/services/badges"
import { getEnv } from "@/lib/env"
import { ImageError, storeImage } from "@/lib/images"
import { deleteObject } from "@/lib/storage/s3"
import { publicUrl } from "@/lib/storage/url"
import { CAPTION_MAX, MAX_PHOTOS_PER_USER_PER_CAMP } from "./photo-limits"

export class PhotoLimitError extends Error {}

export type UploadResult = { id: string; status: "PUBLISHED" | "PENDING" }

/**
 * Üye fotoğrafı: işler (EXIF/GPS silinir, 320/800/1600 WebP), depoya yazar, satırı oluşturur.
 * Birkaç onaylı katkısı olan üye (approvedPostCount >= NEW_USER_LINK_THRESHOLD) hemen yayına girer; yeni üye PENDING.
 */
export async function uploadUserPhoto(args: { campsiteId: string; userId: string; input: Buffer; caption?: string }): Promise<UploadResult> {
  const { campsiteId, userId, input } = args
  const caption = args.caption?.replace(/\s+/g, " ").trim().slice(0, CAPTION_MAX) || null

  const mine = await prisma.photo.count({ where: { campsiteId, uploaderId: userId, source: "USER", status: { not: "DELETED" } } })
  if (mine >= MAX_PHOTOS_PER_USER_PER_CAMP) throw new PhotoLimitError(`Bir kamp alanına en çok ${MAX_PHOTOS_PER_USER_PER_CAMP} fotoğraf ekleyebilirsin.`)

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { approvedPostCount: true } })
  const status = (user?.approvedPostCount ?? 0) >= getEnv().NEW_USER_LINK_THRESHOLD ? "PUBLISHED" : "PENDING"

  const stored = await storeImage(input, `campsites/${campsiteId}`)
  let result: UploadResult
  try {
    result = await prisma.$transaction(async (tx) => {
      const photo = await tx.photo.create({
        data: {
          uploaderId: userId,
          source: "USER",
          campsiteId,
          storageKey: stored.storageKey,
          width: stored.width,
          height: stored.height,
          variants: stored.variants,
          caption,
          status,
        },
        select: { id: true },
      })
      if (status === "PUBLISHED") await tx.campsite.update({ where: { id: campsiteId }, data: { photoCount: { increment: 1 } } })
      return { id: photo.id, status } as UploadResult
    })
  } catch (err) {
    await Promise.allSettled(Object.values(stored.variants).map((k) => deleteObject(k)))
    throw err
  }
  // Yalnızca yayındaki fotoğraf sayılır; onay bekleyenler için moderasyon onayında da evaluateBadges çağrılmalı.
  if (result.status === "PUBLISHED") await evaluateBadges(userId)
  return result
}

export type OwnPhoto = { id: string; url: string; width: number; height: number; caption: string | null; status: "PUBLISHED" | "PENDING" | "HIDDEN" }

export async function listOwnPhotos(campsiteId: string, userId: string): Promise<OwnPhoto[]> {
  const rows = await prisma.photo.findMany({
    where: { campsiteId, uploaderId: userId, source: "USER", status: { not: "DELETED" } },
    orderBy: { createdAt: "desc" },
    select: { id: true, variants: true, width: true, height: true, caption: true, status: true, storageKey: true },
  })
  return rows.map((r) => {
    const v = (r.variants ?? {}) as Record<string, string>
    return { id: r.id, url: publicUrl(v["320"] ?? v["800"] ?? r.storageKey), width: r.width, height: r.height, caption: r.caption, status: r.status as OwnPhoto["status"] }
  })
}

/** Kalıcı silme: depodaki dosyalar ve satır (KVKK: fotoğraf geri getirilmez). */
export async function deletePhoto(photoId: string): Promise<{ campsiteId: string | null; slug: string | null; ownerId: string | null } | null> {
  const p = await prisma.photo.findUnique({ where: { id: photoId }, include: { campsite: { select: { slug: true } } } })
  if (!p) return null
  await prisma.$transaction(async (tx) => {
    // Kapak olarak seçiliyse önce bağı çöz
    if (p.campsiteId) await tx.campsite.updateMany({ where: { id: p.campsiteId, coverPhotoId: p.id }, data: { coverPhotoId: null } })
    await tx.photo.delete({ where: { id: p.id } })
    if (p.campsiteId && p.status === "PUBLISHED") {
      await tx.campsite.updateMany({ where: { id: p.campsiteId, photoCount: { gt: 0 } }, data: { photoCount: { decrement: 1 } } })
    }
  })
  const v = (p.variants ?? {}) as Record<string, string>
  const keys = new Set([p.storageKey, ...Object.values(v)])
  await Promise.allSettled([...keys].map((k) => deleteObject(k)))
  return { campsiteId: p.campsiteId, slug: p.campsite?.slug ?? null, ownerId: p.uploaderId }
}

export { ImageError }
