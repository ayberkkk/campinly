import type { RegionSlug } from "@/lib/geo/regions"
import { parseCampsiteFilters, serializeCampsiteFilters, type Amenity, type CampsiteFilters, type SortKey } from "@/lib/services/campsite-filters"

/**
 * UI filtre durumu. URL kodları, sıra ve doğrulama TEK kaynaktan gelir: lib/services/campsite-filters.ts.
 * Bu modül yalnızca ince bir dönüştürücüdür (amenities her zaman dizi; bbox/near/sayfa UI durumuna girmez).
 */
export type FilterState = {
  /** Coğrafi bölge; il seçilince kalkar (il zaten bölgenin içinde) */
  region?: RegionSlug
  il?: string
  ilce?: string
  fee?: "free" | "paid"
  tents?: boolean
  caravans?: boolean
  amenities: Amenity[]
  minRating?: 1 | 2 | 3 | 4 | 5
  openMonth?: number | "now"
  q?: string
  sort?: SortKey
}

export const EMPTY_FILTERS: FilterState = { amenities: [] }

type Source = Parameters<typeof parseCampsiteFilters>[0]

export function toServerFilters(f: FilterState): CampsiteFilters {
  const out: CampsiteFilters = {}
  if (f.region && !f.il) out.region = f.region
  if (f.il) out.il = f.il
  if (f.il && f.ilce) out.ilce = f.ilce
  if (f.fee) out.fee = f.fee
  if (f.tents) out.tents = true
  if (f.caravans) out.caravans = true
  if (f.amenities.length) out.amenities = f.amenities
  if (f.minRating) out.minRating = f.minRating
  if (f.openMonth) out.openMonth = f.openMonth
  if (f.q) out.q = f.q
  if (f.sort) out.sort = f.sort
  return out
}

export function fromServerFilters(s: CampsiteFilters): FilterState {
  return {
    region: s.il ? undefined : s.region,
    il: s.il,
    ilce: s.il ? s.ilce : undefined,
    fee: s.fee,
    tents: s.tents,
    caravans: s.caravans,
    amenities: s.amenities ?? [],
    minRating: s.minRating,
    openMonth: s.openMonth,
    q: s.q,
    sort: s.sort,
  }
}

export function filtersFromSearch(src: Source): FilterState {
  return fromServerFilters(parseCampsiteFilters(src))
}

export function filtersToParams(f: FilterState, opts: { includeSort?: boolean } = {}): URLSearchParams {
  const s = toServerFilters(f)
  if (opts.includeSort === false) delete s.sort
  return serializeCampsiteFilters(s)
}

/** Kaç farklı filtre etkin (sıralama sayılmaz). */
export function activeFilterCount(f: FilterState): number {
  return (
    (f.il || f.region ? 1 : 0) + (f.fee ? 1 : 0) + (f.tents ? 1 : 0) + (f.caravans ? 1 : 0) + f.amenities.length + (f.minRating ? 1 : 0) + (f.openMonth ? 1 : 0) + (f.q ? 1 : 0)
  )
}

export function sameFilters(a: FilterState, b: FilterState): boolean {
  return filtersToParams(a).toString() === filtersToParams(b).toString()
}

/** Konumu ~1 km'ye yuvarlar (adres çubuğuna/API'ye tam konum yazmayız). */
export function roundCoord(n: number): string {
  return n.toFixed(2)
}
