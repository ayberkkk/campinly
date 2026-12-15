import "server-only"
import { cacheLife, cacheTag } from "next/cache"
import { CAMP_SET_TAGS } from "@/lib/seo/tags"
import { forumTags } from "@/lib/services/forum"
import { loadSitemapEntries, staticSitemapEntries, type SitemapEntry } from "@/lib/services/sitemap-data"

/** Dizin ve tür dosyaları aynı önbellekli listeyi böler; veritabanı saatte bir kez okunur. */
export async function cachedSitemapEntries(): Promise<SitemapEntry[]> {
  "use cache"
  // forum:index: konu açma/silme/yanıt/düzenleme tazeler (beğeni tazelemez); yeniden üretim yalnızca sonraki istekte (tembel).
  cacheTag(...CAMP_SET_TAGS, forumTags.index)
  try {
    const out = await loadSitemapEntries()
    cacheLife("hours")
    return out
  } catch (err) {
    // Derlemede (sahte DB) ya da kısa kesintide boş site haritası saatlerce takılı kalmasın: kısa ömür, yalnızca statik girdiler.
    cacheLife({ stale: 30, revalidate: 60, expire: 3600 })
    if (process.env.NEXT_PHASE !== "phase-production-build") console.error("[sitemap] okunamadı, yalnızca statik girdiler", err)
    return staticSitemapEntries()
  }
}
