import { cacheLife } from "next/cache"

/**
 * `"use cache"` okuma işlevlerinde veritabanı hatası (derlemede sahte DB, kısa kesinti) için ortak yedek.
 * Yalnızca `"use cache"` kapsamı içinden çağır: kısa ömür ayarlar ki yedek değer saatlerce takılı kalmasın.
 * expire ≥ 5 dk: daha kısası önceden oluşturmayı dinamik deliğe çevirir.
 * Başarılı okumadan sonra uzun ömrü çağıran kendisi seçer (`cacheLife("hours")`).
 */
export function degradeCache(label: string, err: unknown): void {
  cacheLife({ stale: 30, revalidate: 60, expire: 3600 })
  if (process.env.NEXT_PHASE !== "phase-production-build") console.error(`[${label}] okunamadı, yedek değer kullanılıyor`, err)
}
