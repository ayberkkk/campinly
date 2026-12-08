import { AMENITIES, AMENITY_URL_CODES } from "@/lib/services/campsite-filters"

import type { Amenity, CampsiteKind, FeeKind, SortKey } from "./campsite-types"

export const AMENITY_ORDER: Amenity[] = [...AMENITIES]

/** Etiket + URL anahtarı (docs/STAGE-B-CONTRACT.md: olanak=su,elektrik,dus,wc,evcil,deniz,orman) */
const AMENITY_LABEL: Record<Amenity, string> = {
  water: "Su",
  electricity: "Elektrik",
  shower: "Duş",
  toilet: "WC",
  pets: "Evcil hayvan",
  nearSea: "Deniz kıyısı",
  forested: "Orman içi",
}
// URL kodu tek kaynaktan (campsite-filters.ts); burada yalnızca Türkçe etiket
export const AMENITY_META = Object.fromEntries(AMENITIES.map((a) => [a, { label: AMENITY_LABEL[a], url: AMENITY_URL_CODES[a] }])) as Record<Amenity, { label: string; url: string }>

export const KIND_LABEL: Record<CampsiteKind, string> = {
  CAMP_SITE: "Kamp alanı",
  CARAVAN_SITE: "Karavan alanı",
}

export const FEE_LABEL: Record<FeeKind, string> = {
  FREE: "Ücretsiz",
  PAID: "Ücretli",
  UNKNOWN: "Ücret bilinmiyor",
}

export const SORT_LABEL: Record<SortKey, string> = {
  rating: "En yüksek puan",
  distance: "En yakın",
  reviews: "En çok yorum",
  name: "Ada göre (A-Z)",
}

const nf1 = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const nf0 = new Intl.NumberFormat("tr-TR")

export const formatRating = (n: number) => nf1.format(n)
export const formatCount = (n: number) => nf0.format(n)

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(50, Math.round(km * 10) * 100)} m`
  if (km < 10) return `${nf1.format(km)} km`
  return `${nf0.format(Math.round(km))} km`
}

function dms(value: number, pos: string, neg: string) {
  const abs = Math.abs(value)
  const d = Math.floor(abs)
  const mFull = (abs - d) * 60
  const m = Math.floor(mFull)
  const s = Math.round((mFull - m) * 60)
  // 60″ taşmasını düzelt
  const [dd, mm, ss] = s === 60 ? (m === 59 ? [d + 1, 0, 0] : [d, m + 1, 0]) : [d, m, s]
  return `${dd}°${String(mm).padStart(2, "0")}′${String(ss).padStart(2, "0")}″ ${value >= 0 ? pos : neg}`
}

/** Harita paftası tarzı koordinat: 40°55′12″ K  29°07′01″ D */
export function formatCoords(lat: number, lng: number): string {
  return `${dms(lat, "K", "G")}  ${dms(lng, "D", "B")}`
}

export function formatCoordsDecimal(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`
}

export function ratingLabel(avg: number | null, count: number): string {
  if (avg === null || count === 0) return "Henüz puan yok"
  return `${formatRating(avg)} / 5, ${formatCount(count)} puan`
}

export function placeLabel(c: { province?: { name: string } | null; district?: { name: string } | null }): string {
  const parts = [c.district?.name, c.province?.name].filter(Boolean)
  return parts.join(", ")
}
