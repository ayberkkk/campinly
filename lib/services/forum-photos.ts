import "server-only"
import { prisma } from "@/lib/db"
import { getEnv } from "@/lib/env"
import type { Prisma } from "@/lib/generated/prisma/client"
import { storeImage } from "@/lib/images"
import { deleteObject } from "@/lib/storage/s3"
import { publicUrl } from "@/lib/storage/url"
import { MAX_PHOTOS_PER_POST } from "./photo-limits"

/**
 * Forum iletisi fotoğrafları. Akış: dosya önce TASLAK olarak yüklenir (`forumPostId` boş, PENDING), ileti kaydedilirken
 * aynı transaction'da iletiye bağlanır. Durum bağlanırken belirlenir: onaylı katkısı olan üyede PUBLISHED, yeni üyede PENDING
 * (yönetimdeki fotoğraf kuyruğu). Bağlanmayan taslaklar 24 saat sonra silinir.
 */

type Tx = Prisma.TransactionClient

/** Taslakları kamp fotoğraflarından ayırır: kampı silinmiş bir kamp fotoğrafı da `campsiteId: null` olabilir. */
const PREFIX = "forum/"
const DRAFT_TTL_MS = 24 * 60 * 60 * 1000
const MAX_DRAFTS = MAX_PHOTOS_PER_POST * 3

/** İletiye bağlanmamış taslaklar (kuyruk ve sayımlarda görünmez). */
export const DRAFT_PHOTO_WHERE = { forumPostId: null, campsiteId: null, storageKey: { startsWith: PREFIX } } satisfies Prisma.PhotoWhereInput

export class PostPhotoError extends Error {}

export type PostPhoto = { id: string; thumbUrl: string; url: string; largeUrl: string; width: number; height: number }

export const POST_PHOTO_SELECT = { id: true, storageKey: true, variants: true, width: true, height: true } satisfies Prisma.PhotoSelect

export function toPostPhoto(p: { id: string; storageKey: string; variants: unknown; width: number; height: number }): PostPhoto {
  const v = (p.variants ?? {}) as Record<string, string>
  return {
    id: p.id,
    thumbUrl: publicUrl(v["320"] ?? p.storageKey),
    url: publicUrl(v["800"] ?? p.storageKey),
    largeUrl: publicUrl(v["1600"] ?? p.storageKey),
    width: p.width,
    height: p.height,
  }
}

const keysOf = (p: { storageKey: string; variants: unknown }) => [...new Set([p.storageKey, ...Object.values((p.variants ?? {}) as Record<string, string>)])]

/** Depo nesnelerini siler; hata vermez (satır zaten kalktı), yalnızca loglar. */
export async function deletePhotoObjects(keys: string[]): Promise<void> {
  if (keys.length === 0) return
  const failed = (await Promise.allSettled(keys.map((k) => deleteObject(k)))).filter((s) => s.status === "rejected").length
  if (failed) console.error(`[forum-photos] ${failed}/${keys.length} depo nesnesi silinemedi`)
}

async function removeDrafts(where: Prisma.PhotoWhereInput, take: number): Promise<number> {
  const rows = await prisma.photo.findMany({ where: { AND: [DRAFT_PHOTO_WHERE, where] }, orderBy: { createdAt: "asc" }, take, select: { id: true, storageKey: true, variants: true } })
  const keys: string[] = []
  let n = 0
  for (const r of rows) {
    // Koşul silerken yeniden denetlenir: bu sırada iletiye bağlanmış taslak silinmez.
    const res = await prisma.photo.deleteMany({ where: { AND: [DRAFT_PHOTO_WHERE, { id: r.id }] } })
    if (res.count) {
      n++
      keys.push(...keysOf(r))
    }
  }
  await deletePhotoObjects(keys)
  return n
}

/** Süresi geçen taslakları temizler (her yüklemede birkaç tane; ayrı zamanlanmış iş gerekmez). */
export function sweepStaleDrafts(now = new Date(), take = 20): Promise<number> {
  return removeDrafts({ createdAt: { lt: new Date(now.getTime() - DRAFT_TTL_MS) } }, take)
}

export async function uploadPostPhotoDraft(userId: string, input: Buffer): Promise<PostPhoto> {
  const drafts = await prisma.photo.count({ where: { ...DRAFT_PHOTO_WHERE, uploaderId: userId, createdAt: { gte: new Date(Date.now() - DRAFT_TTL_MS) } } })
  if (drafts >= MAX_DRAFTS) throw new PostPhotoError("Göndermediğin çok sayıda fotoğraf var. Önce iletini gönder ya da fotoğrafları kaldır.")
  const stored = await storeImage(input, `${PREFIX}${userId}`)
  try {
    const row = await prisma.photo.create({
      data: { uploaderId: userId, source: "USER", storageKey: stored.storageKey, width: stored.width, height: stored.height, variants: stored.variants, status: "PENDING" },
      select: POST_PHOTO_SELECT,
    })
    return toPostPhoto(row)
  } catch (err) {
    await deletePhotoObjects(Object.values(stored.variants))
    throw err
  }
}

/** Yalnızca kendi taslağı; iletiye bağlı fotoğraf buradan silinmez (ileti düzenlenerek çıkarılır). */
export async function deleteOwnDraft(userId: string, id: string): Promise<boolean> {
  return (await removeDrafts({ id, uploaderId: userId }, 1)) > 0
}

/**
 * Taslakları iletiye bağlar (ileti transaction'ı içinde). Başkasının, zaten bağlı ya da silinmiş bir fotoğraf varsa hata verir.
 * Onay bekleyen fotoğraf sayısını döndürür.
 */
export async function attachPostPhotos(tx: Tx, args: { userId: string; postId: string; ids: string[] }): Promise<{ pending: number }> {
  const ids = [...new Set(args.ids)]
  if (ids.length === 0) return { pending: 0 }
  const already = await tx.photo.count({ where: { forumPostId: args.postId, status: { not: "DELETED" } } })
  if (already + ids.length > MAX_PHOTOS_PER_POST) throw new PostPhotoError(`Bir iletiye en çok ${MAX_PHOTOS_PER_POST} fotoğraf ekleyebilirsin.`)
  const user = await tx.user.findUnique({ where: { id: args.userId }, select: { approvedPostCount: true } })
  const status = (user?.approvedPostCount ?? 0) >= getEnv().NEW_USER_LINK_THRESHOLD ? "PUBLISHED" : "PENDING"
  const res = await tx.photo.updateMany({ where: { AND: [DRAFT_PHOTO_WHERE, { id: { in: ids }, uploaderId: args.userId, status: "PENDING" }] }, data: { forumPostId: args.postId, status } })
  if (res.count !== ids.length) throw new PostPhotoError("Fotoğraflardan biri artık yok. Kaldırıp yeniden ekle.")
  return { pending: status === "PENDING" ? ids.length : 0 }
}

/**
 * Düzenlemede ileti fotoğraflarını `ids` kümesine eşitler: kümede olmayan kendi fotoğrafları silinir, yeni taslaklar bağlanır.
 * Moderatörün gizlediği fotoğraflara dokunulmaz. Dönen anahtarlar transaction'dan SONRA depodan silinmeli.
 */
export async function syncPostPhotos(tx: Tx, args: { userId: string; postId: string; ids: string[] }): Promise<string[]> {
  const current = await tx.photo.findMany({ where: { forumPostId: args.postId, uploaderId: args.userId, status: { in: ["PUBLISHED", "PENDING"] } }, select: { id: true, storageKey: true, variants: true } })
  const gone = current.filter((p) => !args.ids.includes(p.id))
  if (gone.length) await tx.photo.deleteMany({ where: { id: { in: gone.map((p) => p.id) } } })
  const have = new Set(current.map((p) => p.id))
  await attachPostPhotos(tx, { ...args, ids: args.ids.filter((id) => !have.has(id)) })
  return gone.flatMap(keysOf)
}

/** İleti(ler) kalıcı silinince fotoğrafları da kaldırır. Dönen anahtarlar transaction'dan SONRA depodan silinmeli. */
export async function markPostPhotosDeleted(tx: Tx, where: Prisma.ForumPostWhereInput): Promise<string[]> {
  const rows = await tx.photo.findMany({ where: { forumPost: where, status: { not: "DELETED" } }, select: { id: true, storageKey: true, variants: true } })
  if (rows.length) await tx.photo.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { status: "DELETED" } })
  return rows.flatMap(keysOf)
}

export type OwnPostPhoto = PostPhoto & { pending: boolean }

/** Yazarın bu iletilerdeki fotoğrafları, onay bekleyenler dahil (düzenleme formu ve "onay bekliyor" notu). */
export async function listOwnPostPhotos(userId: string, postIds: string[]): Promise<Map<string, OwnPostPhoto[]>> {
  const out = new Map<string, OwnPostPhoto[]>()
  if (postIds.length === 0) return out
  const rows = await prisma.photo.findMany({
    where: { forumPostId: { in: postIds }, uploaderId: userId, status: { in: ["PUBLISHED", "PENDING"] } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { ...POST_PHOTO_SELECT, status: true, forumPostId: true },
  })
  for (const r of rows) {
    const list = out.get(r.forumPostId!) ?? []
    list.push({ ...toPostPhoto(r), pending: r.status === "PENDING" })
    out.set(r.forumPostId!, list)
  }
  return out
}
