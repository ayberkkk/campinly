import "server-only"
import { publicUrl } from "@/lib/storage/url"

/**
 * Avatar görüntüleme önceliği (TEK yer): yüklenmiş avatar (`avatarKey`) → Google görseli (`image`) → null (baş harf göster).
 * Sunucu tarafı yardımcıdır (`S3_PUBLIC_URL` istemciye açık değil): sunucu bileşenleri ve servisler kullanır;
 * istemci bileşenlerine hazır URL (string | null) geçirilir. Silinmiş üyede çağıran null göstermelidir (satır zaten temizlenir).
 */
export function avatarUrl(user: { avatarKey?: string | null; image?: string | null } | null | undefined): string | null {
  if (!user) return null
  if (user.avatarKey) return publicUrl(user.avatarKey)
  return user.image || null
}
