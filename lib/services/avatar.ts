import "server-only"

import { randomBytes } from "node:crypto"
import sharp from "sharp"
import { prisma } from "@/lib/db"
import { deleteObject, putObject } from "@/lib/storage/s3"
import { avatarUrl } from "@/lib/ui/avatar"
import { AVATAR_MAX_BYTES, AVATAR_SIZE } from "@/lib/validation/account"

/**
 * Avatar yükleme (aşama e, dilim 2). JPEG/PNG/WebP, ≤ 5 MB; EXIF yönüne göre döndürülür, 256x256 kare kırpılır
 * (cover), WebP'e çevrilir, TÜM metadata (EXIF/GPS/ICC/XMP) silinir. Anahtar: `avatars/<userId>/<rastgele>.webp`.
 * Eski avatar yeni satır yazıldıktan SONRA depodan silinir (hata loglanır). Önbellek etiketi/oturum tazeleme çağıranda.
 */

const MAX_INPUT_PIXELS = 25_000_000
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp"])

export class AvatarError extends Error {}

/** Saf dönüştürme (depo yok): test edilebilir. */
export async function processAvatar(input: Buffer): Promise<Buffer> {
  if (input.length === 0) throw new AvatarError("Boş dosya.")
  if (input.length > AVATAR_MAX_BYTES) throw new AvatarError("Dosya çok büyük (en çok 5 MB).")
  let format: string | undefined
  try {
    format = (await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" }).metadata()).format
  } catch {
    throw new AvatarError("Geçersiz veya desteklenmeyen görsel.")
  }
  if (!format || !ALLOWED_FORMATS.has(format)) throw new AvatarError("Yalnızca JPEG, PNG veya WebP kabul edilir.")
  try {
    // Varsayılan olarak metadata silinir (withMetadata çağrılmaz); rotate() yönü piksellere uygular. Animasyonlu girdide ilk kare.
    return await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" })
      .rotate()
      .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: "cover", position: "centre" })
      .webp({ quality: 82 })
      .toBuffer()
  } catch {
    throw new AvatarError("Görsel işlenemedi.")
  }
}

export function newAvatarKey(userId: string): string {
  return `avatars/${userId}/${randomBytes(12).toString("hex")}.webp`
}

/** Yalnızca bu kullanıcının avatar önekindeki anahtarlar silinir (kaza ile başka nesne silinmesin). */
function ownsKey(userId: string, key: string): boolean {
  return key.startsWith(`avatars/${userId}/`) && !key.includes("..")
}

async function deleteQuietly(userId: string, key: string | null | undefined): Promise<void> {
  if (!key || !ownsKey(userId, key)) return
  try {
    await deleteObject(key)
  } catch (err) {
    console.error("[avatar] eski dosya silinemedi", err instanceof Error ? err.message : err)
  }
}

export type AvatarResult = { avatarKey: string; url: string }

/** Yeni avatarı işler, depoya yazar, satırı günceller, eskisini siler. Silinmiş üyede reddedilir. */
export async function setAvatar(userId: string, input: Buffer): Promise<AvatarResult> {
  const webp = await processAvatar(input)
  const key = newAvatarKey(userId)
  await putObject(key, webp, "image/webp")
  let previous: string | null = null
  try {
    // Eski anahtarı güncellemeyle aynı ifadede oku (eşzamanlı yüklemelerde her eski dosya bir kez silinir).
    const rows = await prisma.$queryRaw<{ old: string | null }[]>`
      UPDATE "User" u SET "avatarKey" = ${key}, "updatedAt" = now()
      FROM (SELECT "id", "avatarKey" AS old FROM "User" WHERE "id" = ${userId} AND "status" <> 'DELETED' FOR UPDATE) p
      WHERE u."id" = p."id"
      RETURNING p.old AS old`
    if (rows.length === 0) throw new AvatarError("Hesap bulunamadı.")
    previous = rows[0].old
  } catch (err) {
    await deleteQuietly(userId, key)
    throw err
  }
  await deleteQuietly(userId, previous)
  return { avatarKey: key, url: avatarUrl({ avatarKey: key }) as string }
}

/** Profil fotoğrafını kaldırır: yüklenen dosya da Google'dan gelen görsel de gider, baş harf kalır. Değişiklik olduysa true. */
export async function removeAvatar(userId: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ old: string | null }[]>`
    UPDATE "User" u SET "avatarKey" = NULL, "image" = NULL, "updatedAt" = now()
    FROM (SELECT "id", "avatarKey" AS old, "image" AS img FROM "User" WHERE "id" = ${userId} FOR UPDATE) p
    WHERE u."id" = p."id" AND (p.old IS NOT NULL OR p.img IS NOT NULL)
    RETURNING p.old AS old`
  if (rows.length === 0) return false
  await deleteQuietly(userId, rows[0].old)
  return true
}
