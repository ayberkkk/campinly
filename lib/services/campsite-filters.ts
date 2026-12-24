import { z } from "zod"

import { regionBySlug, type RegionSlug } from "@/lib/geo/regions"

/**
 * Kamp alanı filtreleri: tipler + URL <-> filtre dönüşümü. SAF modül (server-only DEĞİL):
 * istemci bileşenleri de import edebilir. `lib/services/campsites.ts` bunu yeniden dışa aktarır.
 *
 * URL parametreleri (Türkçe, paylaşılabilir):
 *   bolge (7 coğrafi bölge), il, ilce, ucret=ucretsiz|ucretli, cadir=1, karavan=1, olanak=su,elektrik,dus,wc,evcil,deniz,orman,
 *   puan=1..5, acik=1..12|bu-ay (o ay açık olduğu bilinenler), q, bbox=lng,lat,lng,lat, yakin=lat,lng, yaricap=km, sirala=puan|mesafe|yorum|ad,
 *   sayfa, boyut (sayfa boyutu; sözleşme dışı ek)
 */

export const AMENITIES = ["water", "electricity", "shower", "toilet", "pets", "nearSea", "forested"] as const
export type Amenity = (typeof AMENITIES)[number]

export type SortKey = "rating" | "distance" | "reviews" | "name"

export type CampsiteFilters = {
  region?: RegionSlug
  il?: string
  ilce?: string
  fee?: "free" | "paid"
  tents?: boolean
  caravans?: boolean
  amenities?: Amenity[]
  minRating?: 1 | 2 | 3 | 4 | 5
  /** 1-12 ya da "now" (Türkiye saatiyle içinde bulunulan ay; URL'de "bu-ay"). */
  openMonth?: number | "now"
  q?: string
  bbox?: [number, number, number, number] // [minLng, minLat, maxLng, maxLat]
  near?: { lat: number; lng: number; radiusKm?: number }
  sort?: SortKey
  page?: number
  pageSize?: number
}

export const DEFAULT_RADIUS_KM = 50
export const MAX_RADIUS_KM = 500
export const DEFAULT_PAGE_SIZE = 24
export const MAX_PAGE_SIZE = 60
export const MAX_PAGE = 10_000
export const MAX_Q_LENGTH = 100

/** URL olanak kodu <-> Amenity (sıra = kanonik serileştirme sırası). */
export const AMENITY_URL_CODES: Record<Amenity, string> = {
  water: "su",
  electricity: "elektrik",
  shower: "dus",
  toilet: "wc",
  pets: "evcil",
  nearSea: "deniz",
  forested: "orman",
}
const URL_CODE_TO_AMENITY = new Map(Object.entries(AMENITY_URL_CODES).map(([k, v]) => [v, k as Amenity]))

const SORT_URL: Record<SortKey, string> = { rating: "puan", distance: "mesafe", reviews: "yorum", name: "ad" }
const URL_TO_SORT = new Map(Object.entries(SORT_URL).map(([k, v]) => [v, k as SortKey]))

export type SearchParamsInput = Record<string, string | string[] | undefined> | URLSearchParams

function first(sp: SearchParamsInput, key: string): string | undefined {
  if (sp instanceof URLSearchParams) return sp.get(key) ?? undefined
  const v = sp[key]
  return Array.isArray(v) ? v[0] : v
}

const slugSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80)
const numStr = z.string().trim().regex(/^-?\d+(?:\.\d+)?$/).transform(Number)
const lat = numStr.pipe(z.number().min(-90).max(90))
const lng = numStr.pipe(z.number().min(-180).max(180))

/** Hatalı/bilinmeyen parametreler yok sayılır; hiçbir zaman fırlatmaz. */
export function parseCampsiteFilters(sp: SearchParamsInput): CampsiteFilters {
  const f: CampsiteFilters = {}

  const bolge = regionBySlug(first(sp, "bolge"))
  if (bolge) f.region = bolge.slug
  const il = slugSchema.safeParse(first(sp, "il"))
  if (il.success) f.il = il.data
  const ilce = slugSchema.safeParse(first(sp, "ilce"))
  if (ilce.success) f.ilce = ilce.data

  const ucret = first(sp, "ucret")
  if (ucret === "ucretsiz") f.fee = "free"
  else if (ucret === "ucretli") f.fee = "paid"

  if (first(sp, "cadir") === "1") f.tents = true
  if (first(sp, "karavan") === "1") f.caravans = true

  const olanak = first(sp, "olanak")
  if (olanak) {
    const set = new Set<Amenity>()
    for (const code of olanak.split(",")) {
      const a = URL_CODE_TO_AMENITY.get(code.trim().toLowerCase())
      if (a) set.add(a)
    }
    if (set.size) f.amenities = AMENITIES.filter((a) => set.has(a))
  }

  const puan = first(sp, "puan")
  if (puan && /^[1-5]$/.test(puan.trim())) f.minRating = Number(puan.trim()) as CampsiteFilters["minRating"]

  const acik = first(sp, "acik")?.trim()
  if (acik === "bu-ay") f.openMonth = "now"
  else if (acik && /^(?:[1-9]|1[0-2])$/.test(acik)) f.openMonth = Number(acik)

  const q = first(sp, "q")?.replace(/\s+/g, " ").trim().slice(0, MAX_Q_LENGTH)
  if (q) f.q = q

  const bboxRaw = first(sp, "bbox")
  if (bboxRaw) {
    const p = bboxRaw.split(",")
    if (p.length === 4) {
      const [w, s, e, n] = [lng.safeParse(p[0]), lat.safeParse(p[1]), lng.safeParse(p[2]), lat.safeParse(p[3])]
      if (w.success && s.success && e.success && n.success && w.data < e.data && s.data < n.data) f.bbox = [w.data, s.data, e.data, n.data]
    }
  }

  const yakinRaw = first(sp, "yakin")?.split(",")
  if (yakinRaw?.length === 2) {
    const la = lat.safeParse(yakinRaw[0])
    const ln = lng.safeParse(yakinRaw[1])
    if (la.success && ln.success) {
      f.near = { lat: la.data, lng: ln.data }
      const yaricap = first(sp, "yaricap")
      if (yaricap && /^\d+(?:\.\d+)?$/.test(yaricap.trim())) {
        const r = Number(yaricap.trim())
        if (r > 0 && r <= MAX_RADIUS_KM) f.near.radiusKm = r
      }
    }
  }

  const sirala = URL_TO_SORT.get(first(sp, "sirala") ?? "")
  if (sirala && (sirala !== "distance" || f.near)) f.sort = sirala

  const sayfa = first(sp, "sayfa")
  if (sayfa && /^\d{1,5}$/.test(sayfa.trim())) {
    const n = Number(sayfa.trim())
    if (n >= 1 && n <= MAX_PAGE) f.page = n
  }
  const boyut = first(sp, "boyut")
  if (boyut && /^\d{1,3}$/.test(boyut.trim())) {
    const n = Number(boyut.trim())
    if (n >= 1) f.pageSize = Math.min(n, MAX_PAGE_SIZE)
  }
  return f
}

const trimNum = (n: number) => String(Math.round(n * 1e6) / 1e6)

/** Kanonik URL sorgusu: sabit sıra; varsayılan sayfa (1) yazılmaz. */
export function serializeCampsiteFilters(f: CampsiteFilters): URLSearchParams {
  const sp = new URLSearchParams()
  if (f.region) sp.set("bolge", f.region)
  if (f.il) sp.set("il", f.il)
  if (f.ilce) sp.set("ilce", f.ilce)
  if (f.fee) sp.set("ucret", f.fee === "free" ? "ucretsiz" : "ucretli")
  if (f.tents) sp.set("cadir", "1")
  if (f.caravans) sp.set("karavan", "1")
  if (f.amenities?.length) {
    const set = new Set(f.amenities)
    const codes = AMENITIES.filter((a) => set.has(a)).map((a) => AMENITY_URL_CODES[a])
    if (codes.length) sp.set("olanak", codes.join(","))
  }
  if (f.minRating) sp.set("puan", String(f.minRating))
  if (f.openMonth) sp.set("acik", f.openMonth === "now" ? "bu-ay" : String(f.openMonth))
  if (f.q) sp.set("q", f.q)
  if (f.bbox) sp.set("bbox", f.bbox.map(trimNum).join(","))
  if (f.near) {
    sp.set("yakin", `${trimNum(f.near.lat)},${trimNum(f.near.lng)}`)
    if (f.near.radiusKm !== undefined) sp.set("yaricap", trimNum(f.near.radiusKm))
  }
  if (f.sort && (f.sort !== "distance" || f.near)) sp.set("sirala", SORT_URL[f.sort])
  if (f.page && f.page > 1) sp.set("sayfa", String(f.page))
  if (f.pageSize) sp.set("boyut", String(f.pageSize))
  return sp
}

// ---------------------------------------------------------------------------
// Türkçe-duyarlı arama anahtarı
// ---------------------------------------------------------------------------

const FOLD: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" }

/** "İğneada" -> "igneada", "ÇIRALI" -> "cirali". SQL tarafındaki `fold()` ile aynı eşlemeyi yapar. */
export function foldTr(input: string): string {
  return input
    .replace(/İ/g, "i")
    .replace(/I/g, "i")
    .toLocaleLowerCase("tr")
    .replace(/[çğıöşüâîû]/g, (c) => FOLD[c] ?? c)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

// ---------------------------------------------------------------------------
// Çıktı tipleri
// ---------------------------------------------------------------------------

export type CampsiteListItem = {
  id: string
  slug: string
  name: string
  kind: "CAMP_SITE" | "CARAVAN_SITE"
  lat: number
  lng: number
  province?: { name: string; slug: string }
  district?: { name: string; slug: string }
  fee: "FREE" | "PAID" | "UNKNOWN"
  /** true / false / null (= bilinmiyor). */
  amenities: Record<Amenity, boolean | null>
  tentsAllowed: boolean | null
  caravansAllowed: boolean | null
  /** Hiç puan yoksa null. */
  ratingAvg: number | null
  ratingCount: number
  reviewCount: number
  stayCount: number
  /** Yalnızca `near` verildiğinde. */
  distanceKm?: number
  coverPhotoUrl: string | null
}
