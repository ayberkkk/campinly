import type { Metadata } from "next"
import { cacheLife } from "next/cache"
import { Suspense } from "react"
import { MAP_KEYWORDS } from "@/lib/seo/keywords"

import { Explorer } from "@/components/map/explorer"
import { ExplorerSkeleton } from "@/components/map/explorer-skeleton"
import { SHARE_IMAGE } from "@/lib/seo/share-image"
import { degradeCache } from "@/lib/cache/read-fallback"
import { listProvincesWithCounts } from "@/lib/services/campsites"
import type { ProvinceCount } from "@/lib/ui/campsite-types"

const DESCRIPTION = "Türkiye'deki kamp ve karavan alanlarını haritada keşfet. Ücret, olanak ve puana göre süz, yakınındaki alanları bul."

export const metadata: Metadata = {
  title: "Kamp haritası",
  description: DESCRIPTION,
  keywords: MAP_KEYWORDS,
  // Süzgeçler adreste durur (?il=…); hepsi tek harita sayfası sayılır.
  alternates: { canonical: "/harita" },
  openGraph: { type: "website", locale: "tr_TR", siteName: "Campinly", title: "Türkiye kamp haritası", description: DESCRIPTION, url: "/harita", images: [SHARE_IMAGE] },
}

async function getProvinces(): Promise<ProvinceCount[]> {
  "use cache"
  try {
    const out = await listProvincesWithCounts()
    cacheLife("hours")
    return out
  } catch (err) {
    degradeCache("provinces", err)
    return []
  }
}

async function ExplorerLoader() {
  let provinces: ProvinceCount[] = []
  try {
    provinces = (await getProvinces()).filter((p) => p.count > 0).sort((a, b) => b.count - a.count)
  } catch {
    // Veri katmanı yanıt vermese de harita açılır; il çipleri boş kalır.
  }
  return <Explorer provinces={provinces} />
}

export default function HomePage() {
  return (
    // data-fullbleed: globals.css bu işarete bakarak sayfayı app kabuğuna çevirir (alt bilgi gizlenir, kaydırma yok)
    <div data-fullbleed className="flex min-h-0 flex-1 flex-col">
      <h1 className="sr-only">Türkiye kamp alanları haritası</h1>
      <Suspense fallback={<ExplorerSkeleton />}>
        <ExplorerLoader />
      </Suspense>
    </div>
  )
}
