import type { Bbox, CampsiteListItem, CampsiteSearchResult, PointsFC } from "@/lib/ui/campsite-types"
import { filtersToParams, type FilterState } from "@/lib/ui/filter-params"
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

export function itemsToFC(items: CampsiteListItem[]): PointsFC {
  return {
    type: "FeatureCollection",
    features: items.map((c) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [c.lng, c.lat] },
      properties: { id: c.id, slug: c.slug, name: c.name, kind: c.kind, fee: c.fee, rating: c.ratingAvg, cover: c.coverPhotoUrl },
    })),
  }
}

/** Filtreye uyan TÜM kampları (üst sınır dahilinde) sayfalayarak toplar; harita kaynağı için. */
export async function fetchAllMatching(f: FilterState, signal: AbortSignal, cap = 1200): Promise<CampsiteListItem[]> {
  const first = await fetchCampsites(apiParams(f, { size: 60, sort: "name" }), signal)
  const all = [...first.items]
  const pages = Math.min(Math.ceil(first.total / Math.max(1, first.pageSize)), Math.ceil(cap / Math.max(1, first.pageSize)))
  for (let start = 2; start <= pages; start += 4) {
    const batch = await Promise.all(
      Array.from({ length: Math.min(4, pages - start + 1) }, (_, i) =>
        fetchCampsites(apiParams(f, { size: 60, sort: "name", page: start + i }), signal)
      )
    )
    for (const b of batch) all.push(...b.items)
  }
  return all
}
