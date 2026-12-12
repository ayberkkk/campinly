import "server-only"

import { cacheLife } from "next/cache"

import { degradeCache } from "@/lib/cache/read-fallback"
import { searchCampsites } from "@/lib/services/campsites"
import { AMENITY_ORDER, placeLabel } from "@/lib/ui/campsite-format"
import type { Amenity, CampsiteKind, FeeKind } from "@/lib/ui/campsite-types"
import { campTitle, isUnnamed } from "@/lib/ui/display-name"

export type FeaturedCamp = {
  slug: string
  title: string
  place: string
  provinceSlug: string | null
  kind: CampsiteKind
  fee: FeeKind
  ratingAvg: number | null
  ratingCount: number
  coverPhotoUrl: string | null
  amenities: Record<Amenity, boolean | null>
}

/** En az bu kadar kart gösterilir; puanlı alan yetmezse adı olan, olanak bilgisi zengin alanlarla tamamlanır ("Puan yok" yazar). */
const MIN_CARDS = 6
const MAX_CARDS = 10

/** Öne çıkan alanlar: puanı yüksek, adı olan, yayında olanlar. Saatlik önbellek. */
export async function getFeaturedCamps(): Promise<FeaturedCamp[]> {
  "use cache"
  try {
    const out = await loadFeaturedCamps()
    cacheLife("hours")
    return out
  } catch (err) {
    degradeCache("featured", err)
    return []
  }
}

async function loadFeaturedCamps(): Promise<FeaturedCamp[]> {
  const top = await searchCampsites({ sort: "rating", pageSize: 40 })
  const named = top.items.filter((c) => !isUnnamed(c.name))
  const rated = named.filter((c) => c.ratingAvg !== null)
  const richness = (c: (typeof named)[number]) => AMENITY_ORDER.filter((a) => c.amenities[a] === true).length + (c.coverPhotoUrl ? 3 : 0)
  const filler = named.filter((c) => c.ratingAvg === null).sort((a, b) => richness(b) - richness(a))
  const picked = [...rated.slice(0, MAX_CARDS), ...(rated.length < MIN_CARDS ? filler.slice(0, MIN_CARDS - rated.length) : [])]
  return picked.map((c) => ({
    slug: c.slug,
    title: campTitle(c).title,
    place: placeLabel(c),
    provinceSlug: c.province?.slug ?? null,
    kind: c.kind,
    fee: c.fee,
    ratingAvg: c.ratingAvg,
    ratingCount: c.ratingCount,
    coverPhotoUrl: c.coverPhotoUrl,
    amenities: c.amenities,
  }))
}
