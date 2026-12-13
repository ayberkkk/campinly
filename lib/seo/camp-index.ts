import { isUnnamed } from "@/lib/ui/display-name"

/** Adı olmayan kampta açıklama bu uzunluktan kısaysa sayfayı ayırt edici saymayız. */
export const CAMP_DESCRIPTION_MIN = 80

type CampIndexInput = {
  name: string
  description: string | null
  ratingCount: number
  reviewCount: number
  coverPhotoUrl: string | null
  photos: readonly unknown[]
}

/**
 * Kamp sayfası arama dizinine girsin mi? Adı olan her kamp girer. Adı olmayanların başlığı yerden üretilir
 * ("Marmaris'te kamp alanı") ve yüzlercesi aynıdır; yalnızca puan, yorum, fotoğraf ya da işe yarar açıklama varsa girer.
 * Sayfa ziyaretçiye her durumda açıktır; koşul sağlanınca kendiliğinden dizine açılır.
 * SQL aynası: `indexableCamp` (lib/services/sitemap-data.ts). Birini değiştirirsen ötekini de güncelle.
 */
export function isCampIndexable(c: CampIndexInput): boolean {
  if (!isUnnamed(c.name)) return true
  return c.ratingCount > 0 || c.reviewCount > 0 || c.photos.length > 0 || c.coverPhotoUrl !== null || (c.description ?? "").trim().length >= CAMP_DESCRIPTION_MIN
}
