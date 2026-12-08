import "server-only"

import { cacheLife } from "next/cache"

import { prisma } from "@/lib/db"
import { getMapPoints, listProvincesWithCounts, searchCampsites } from "@/lib/services/campsites"
import { campTitle, isUnnamed } from "@/lib/ui/display-name"

/** Haritanın görünen kutusu (Türkiye). Eşit dikdörtgen izdüşüm; yatay ölçek cos(39°) ile düzeltilmiş (viewBox 1000x430). */
const B = { w: 25.6, e: 44.9, s: 35.8, n: 42.2 }
export const VB = { w: 1000, h: 430 }
const px = (lng: number) => ((lng - B.w) / (B.e - B.w)) * VB.w
const py = (lat: number) => ((B.n - lat) / (B.n - B.s)) * VB.h
export const pos = (lng: number, lat: number) => ({ x: px(lng), y: py(lat) })

export type LandingData = {
  total: number
  provinceCount: number
  free: number
  caravans: number
  /** Batı→doğu şeritlere bölünmüş nokta yolları (tek path: "M x y h0" + yuvarlak uç = nokta) */
  bands: string[]
  freePath: string
  /** İl sınırları (sadeleştirilmiş, izdüşürülmüş tek path); sınır verisi yoksa boş */
  outline: string
  topProvinces: { name: string; slug: string; count: number }[]
  featured: { slug: string; title: string; place: string; x: number; y: number; kind: "CAMP_SITE" | "CARAVAN_SITE"; fee: "FREE" | "PAID" | "UNKNOWN" }[]
}

const BANDS = 10

type Ring = number[][]
function ringPath(r: Ring) {
  return "M" + r.map(([lng, lat]) => `${px(lng).toFixed(1)} ${py(lat).toFixed(1)}`).join("L") + "Z"
}

/** İl poligonlarının dış halkaları: DB'deki sınırlar (bc içe aktardı), PostGIS ile sadeleştirilir. */
async function loadOutline(): Promise<string> {
  try {
    const rows = await prisma.$queryRaw<{ g: string }[]>`SELECT ST_AsGeoJSON(ST_SimplifyPreserveTopology("geom"::geometry, 0.035)) AS g FROM "Province" WHERE "geom" IS NOT NULL`
    const parts: string[] = []
    for (const { g } of rows) {
      const geo = JSON.parse(g) as { type: string; coordinates: number[][][] | number[][][][] }
      const polys = (geo.type === "Polygon" ? [geo.coordinates] : geo.coordinates) as number[][][][]
      for (const poly of polys) if (poly[0]?.length > 3) parts.push(ringPath(poly[0]))
    }
    return parts.join("")
  } catch {
    return ""
  }
}

/** Açılış sayfası için tüm gerçek veri; saatlik önbellek. Nokta şekli Türkiye'nin kendisini çizer. */
export async function getLandingData(): Promise<LandingData> {
  "use cache"
  cacheLife("hours")
  const [fc, provinces, top, outline] = await Promise.all([
    getMapPoints(),
    listProvincesWithCounts(),
    searchCampsites({ sort: "rating", pageSize: 40 }),
    loadOutline(),
  ])
  const bands: string[][] = Array.from({ length: BANDS }, () => [])
  const freeD: string[] = []
  let free = 0
  let caravans = 0
  for (const f of fc.features) {
    const [lng, lat] = f.geometry.coordinates
    if (lng < B.w || lng > B.e || lat < B.s || lat > B.n) continue
    const x = px(lng)
    const y = py(lat)
    const d = `M${x.toFixed(1)} ${y.toFixed(1)}h0`
    bands[Math.min(BANDS - 1, Math.floor((x / VB.w) * BANDS))].push(d)
    if (f.properties.fee === "FREE") {
      free++
      freeD.push(d)
    }
    if (f.properties.kind === "CARAVAN_SITE") caravans++
  }
  // Öne çıkan: adı olan, puanlı; il çeşitliliği için her ilden en çok bir tane
  const seen = new Set<string>()
  const featured: LandingData["featured"] = []
  for (const c of top.items) {
    if (isUnnamed(c.name) || c.ratingAvg === null) continue
    const key = c.province?.slug ?? c.slug
    if (seen.has(key)) continue
    seen.add(key)
    const { x, y } = pos(c.lng, c.lat)
    if (x < 70 || x > 930) continue // kenardaki pin etiketi kırpılır
    featured.push({ slug: c.slug, title: campTitle(c).title, place: c.province?.name ?? "", x, y, kind: c.kind, fee: c.fee })
    if (featured.length === 3) break
  }
  const withCamps = provinces.filter((p) => p.count > 0)
  return {
    total: fc.features.length,
    provinceCount: withCamps.length,
    free,
    caravans,
    bands: bands.map((b) => b.join("")),
    freePath: freeD.join(""),
    outline,
    topProvinces: [...withCamps].sort((a, b) => b.count - a.count).slice(0, 7).map((p) => ({ name: p.name, slug: p.slug, count: p.count })),
    featured,
  }
}
