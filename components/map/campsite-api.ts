import type { Bbox, CampsiteSearchResult, PointsFC } from "@/lib/ui/campsite-types"
import { filtersToParams, type FilterState } from "@/lib/ui/filter-params"
import type { AreasFC } from "@/lib/services/map-areas"
import type { SortKey } from "@/lib/ui/campsite-types"

/** İstemci tarafı /api/campsites ve /api/map/points erişimi (docs/STAGE-B-CONTRACT.md). */
export type NearPoint = { lat: number; lng: number }

const SORT_URL: Record<SortKey, string> = { rating: "puan", distance: "mesafe", reviews: "yorum", name: "ad" }

export function apiParams(
  f: FilterState,
  extra: { bbox?: Bbox; near?: NearPoint | null; radiusKm?: number; sort?: SortKey; page?: number; size?: number } = {}
): URLSearchParams {
  const p = filtersToParams({ ...f, sort: undefined })
  if (extra.bbox) p.set("bbox", extra.bbox.map((n) => n.toFixed(5)).join(","))
  if (extra.near) {
    p.set("yakin", `${extra.near.lat.toFixed(2)},${extra.near.lng.toFixed(2)}`)
    if (extra.radiusKm) p.set("yaricap", String(extra.radiusKm))
  }
  const sort = extra.sort ?? f.sort
  if (sort && (sort !== "distance" || extra.near)) p.set("sirala", SORT_URL[sort])
  if (extra.page && extra.page > 1) p.set("sayfa", String(extra.page))
  if (extra.size) p.set("boyut", String(extra.size))
  return p
}

export async function fetchCampsites(params: URLSearchParams, signal?: AbortSignal): Promise<CampsiteSearchResult> {
  const res = await fetch(`/api/campsites?${params.toString()}`, { signal, headers: { accept: "application/json" } })
  if (res.status === 429) throw new Error("Çok fazla istek. Birkaç saniye sonra tekrar dene.")
  if (!res.ok) throw new Error("Kamp alanları alınamadı.")
  return (await res.json()) as CampsiteSearchResult
}

const areaCache = new Map<string, Promise<AreasFC>>()
/** Sınırlar: boş sorgu 7 bölgeyi, `il` / `il&ilce` tek alanı getirir. Aynı alan oturumda bir kez indirilir. */
export function fetchAreas(query = ""): Promise<AreasFC> {
  const hit = areaCache.get(query)
  if (hit) return hit
  const p = fetch(`/api/map/areas${query ? `?${query}` : ""}`, { headers: { accept: "application/json" } }).then((r) => {
    if (!r.ok) throw new Error("Harita sınırları alınamadı.")
    return r.json() as Promise<AreasFC>
  })
  areaCache.set(query, p)
  p.catch(() => areaCache.delete(query))
  return p
}

let pointsPromise: Promise<PointsFC> | null = null
export function fetchMapPoints(): Promise<PointsFC> {
  pointsPromise ??= fetch("/api/map/points", { headers: { accept: "application/json" } })
    .then((r) => {
      if (r.status === 429) throw new Error("Çok fazla istek. Birkaç saniye sonra tekrar dene.")
      if (!r.ok) throw new Error("Harita noktaları alınamadı.")
      return r.json() as Promise<PointsFC>
    })
    .catch((e) => {
      pointsPromise = null
      throw e
    })
  return pointsPromise
}

/** Filtreye uyan noktalar tek istekte (sunucu süzer); yakın konum ve görünüm kutusu gönderilmez. */
export async function fetchFilteredPoints(f: FilterState, signal: AbortSignal): Promise<PointsFC> {
  const params = apiParams(f)
  const res = await fetch(`/api/map/points?${params.toString()}`, { signal, headers: { accept: "application/json" } })
  if (res.status === 429) throw new Error("Çok fazla istek. Birkaç saniye sonra tekrar dene.")
  if (!res.ok) throw new Error("Harita noktaları alınamadı.")
  return (await res.json()) as PointsFC
}
