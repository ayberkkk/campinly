import "server-only"

import { cacheLife } from "next/cache"

import { degradeCache } from "@/lib/cache/read-fallback"
import { PROVINCE_PHOTOS } from "@/components/landing/province-photos"
import { prisma } from "@/lib/db"
import { getMapPoints, listProvincesWithCounts, searchCampsites } from "@/lib/services/campsites"
import { campTitle, isUnnamed } from "@/lib/ui/display-name"

/** Haritanın görünen kutusu (Türkiye). Eşit dikdörtgen izdüşüm; yatay ölçek cos(39°) ile düzeltilmiş (viewBox 1000x430). */
const B = { w: 25.6, e: 44.9, s: 35.8, n: 42.2 }
export const VB = { w: 1000, h: 430 }
const px = (lng: number) => ((lng - B.w) / (B.e - B.w)) * VB.w
const py = (lat: number) => ((B.n - lat) / (B.n - B.s)) * VB.h
export const pos = (lng: number, lat: number) => ({ x: px(lng), y: py(lat) })

/** İl küçük haritası: PM_VB kutusuna sığdırılmış sınır + gerçek kamp noktaları (tek path'ler). */
export type ProvinceMap = { outline: string; dots: string; free: string }
export const PM_VB = { w: 240, h: 120 }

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
  topProvinces: { name: string; slug: string; count: number; map: ProvinceMap | null }[]
  featured: { slug: string; title: string; place: string; x: number; y: number; kind: "CAMP_SITE" | "CARAVAN_SITE"; fee: "FREE" | "PAID" | "UNKNOWN" }[]
}

const BANDS = 10
/** İl kaydırıcısındaki il sayısı */
const TOP_PROVINCES = 18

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

/** En çok kampı olan illerin küçük haritaları: ilin kendi sınırı, içine o ilin kamp noktaları. */
export async function loadProvinceMaps(slugs: string[]): Promise<Record<string, ProvinceMap>> {
  if (slugs.length === 0) return {}
  try {
    const [geoms, pts] = await Promise.all([
      prisma.$queryRaw<{ slug: string; g: string }[]>`SELECT "slug", ST_AsGeoJSON(ST_SimplifyPreserveTopology("geom"::geometry, 0.012)) AS g FROM "Province" WHERE "geom" IS NOT NULL AND "slug" = ANY(${slugs})`,
      prisma.$queryRaw<{ slug: string; fee: string; lng: number; lat: number }[]>`SELECT p."slug", c."fee"::text AS fee, ST_X(c."location"::geometry) AS lng, ST_Y(c."location"::geometry) AS lat FROM "Campsite" c JOIN "Province" p ON p."id" = c."provinceId" WHERE c."status" = 'PUBLISHED' AND p."slug" = ANY(${slugs})`,
    ])
    const out: Record<string, ProvinceMap> = {}
    const PAD = 9
    for (const { slug, g } of geoms) {
      const geo = JSON.parse(g) as { type: string; coordinates: number[][][] | number[][][][] }
      const polys = (geo.type === "Polygon" ? [geo.coordinates] : geo.coordinates) as number[][][][]
      const rings = polys.map((poly) => poly[0]).filter((r) => r && r.length > 3)
      if (rings.length === 0) continue
      const mine = pts.filter((p) => p.slug === slug)
      let [minLng, maxLng, minLat, maxLat] = [Infinity, -Infinity, Infinity, -Infinity]
      for (const r of rings) for (const [lng, lat] of r) [minLng, maxLng, minLat, maxLat] = [Math.min(minLng, lng), Math.max(maxLng, lng), Math.min(minLat, lat), Math.max(maxLat, lat)]
      const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180)
      const scale = Math.min((PM_VB.w - 2 * PAD) / ((maxLng - minLng) * k), (PM_VB.h - 2 * PAD) / (maxLat - minLat))
      const ox = (PM_VB.w - (maxLng - minLng) * k * scale) / 2
      const oy = (PM_VB.h - (maxLat - minLat) * scale) / 2
      const X = (lng: number) => (ox + (lng - minLng) * k * scale).toFixed(1)
      const Y = (lat: number) => (oy + (maxLat - lat) * scale).toFixed(1)
      const outline = rings.map((r) => "M" + r.map(([lng, lat]) => `${X(lng)} ${Y(lat)}`).join("L") + "Z").join("")
      const dot = (p: { lng: number; lat: number }) => `M${X(p.lng)} ${Y(p.lat)}h0`
      out[slug] = { outline, dots: mine.filter((p) => p.fee !== "FREE").map(dot).join(""), free: mine.filter((p) => p.fee === "FREE").map(dot).join("") }
    }
    return out
  } catch {
    return {}
  }
}

/** Açılış sayfası için tüm gerçek veri; saatlik önbellek. Nokta şekli Türkiye'nin kendisini çizer. */
export async function getLandingData(): Promise<LandingData> {
  "use cache"
  try {
    const out = await loadLandingData()
    cacheLife("hours")
    return out
  } catch (err) {
    degradeCache("landing-data", err)
    return { total: 0, provinceCount: 0, free: 0, caravans: 0, bands: Array.from({ length: BANDS }, () => ""), freePath: "", outline: "", topProvinces: [], featured: [] }
  }
}

async function loadLandingData(): Promise<LandingData> {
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
  const topProv = [...withCamps].sort((a, b) => b.count - a.count).slice(0, TOP_PROVINCES)
  // Fotoğrafı olan illerin nokta haritasına gerek yok
  const maps = await loadProvinceMaps(topProv.filter((p) => !PROVINCE_PHOTOS.has(p.slug)).map((p) => p.slug))
  return {
    total: fc.features.length,
    provinceCount: withCamps.length,
    free,
    caravans,
    bands: bands.map((b) => b.join("")),
    freePath: freeD.join(""),
    outline,
    topProvinces: topProv.map((p) => ({ name: p.name, slug: p.slug, count: p.count, map: maps[p.slug] ?? null })),
    featured,
  }
}
