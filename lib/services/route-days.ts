/**
 * Gün planı: rota hattını günlük km'ye böler, her gün sonu için geceleme kampı seçer.
 * Saf ve istemcide de güvenli (yalnızca tip içe aktarır). Mesafeler kuş uçuşu hat üzerindendir.
 */
import type { RouteCamp, RouteResult } from "@/lib/services/route"
import { campTitle } from "@/lib/ui/display-name"

export type RouteDayStop = { slug: string; name: string; lat: number; lng: number; km: number }
export type RouteDay = { day: number; fromKm: number; toKm: number; stop: RouteDayStop | null; alternatives: RouteDayStop[] }

/** Gün başından itibaren hedef pencere (günlük km'nin katı). */
const WINDOW_MIN = 0.8
const WINDOW_MAX = 1.1
/** Pencere boşsa en fazla bu kadar erken durulur. */
const EARLIEST = 0.4
/** Son güne bundan kısa yol bırakan durak seçilmez. */
const MIN_LAST_DAY = 0.3
const ALTERNATIVES = 2

/** Kaynaklı not > puan > olanak; hattan uzaklık ve hedeften sapma küçük ceza. */
function score(c: RouteCamp, targetKm: number, dailyKm: number) {
  const { ratingAvg, ratingCount, amenities } = c.item
  const rating = ratingCount > 0 && ratingAvg !== null ? (ratingAvg / 5) * (1 + Math.min(1, Math.log10(1 + ratingCount) / 2)) : 0
  const facilities = [amenities.shower, amenities.water, amenities.electricity].filter((v) => v === true).length
  return (c.note ? 2 : 0) + rating + facilities * 0.5 - c.offKm / 50 - Math.abs(c.alongKm - targetKm) / dailyKm
}

const toStop = (c: RouteCamp): RouteDayStop => ({ slug: c.item.slug, name: campTitle(c.item).title, lat: c.item.lat, lng: c.item.lng, km: c.alongKm })

export function planRouteDays(result: RouteResult, dailyKm: number): RouteDay[] {
  const total = result.totalKm
  if (!(total > 0) || !(dailyKm > 0)) return []
  const days: RouteDay[] = []
  let fromKm = 0
  // Kalan yol bir güne (üst sınır dahil) sığana kadar gece durağı ara
  while (total - fromKm > dailyKm * WINDOW_MAX) {
    const latest = total - dailyKm * MIN_LAST_DAY
    const target = Math.min(fromKm + dailyKm, latest)
    const within = (min: number, max: number) =>
      result.camps.filter((c) => c.alongKm >= fromKm + dailyKm * min && c.alongKm <= Math.min(latest, fromKm + dailyKm * max))
    let ranked = within(WINDOW_MIN, WINDOW_MAX).sort(
      (a, b) => score(b, target, dailyKm) - score(a, target, dailyKm) || a.alongKm - b.alongKm || a.item.slug.localeCompare(b.item.slug),
    )
    // Pencere boş: pencerenin hemen gerisindeki en yakın kamplar
    if (!ranked.length)
      ranked = within(EARLIEST, WINDOW_MIN).sort((a, b) => b.alongKm - a.alongKm || a.offKm - b.offKm || a.item.slug.localeCompare(b.item.slug))
    const [best, ...rest] = ranked
    const toKm = best ? best.alongKm : target
    days.push({ day: days.length + 1, fromKm, toKm, stop: best ? toStop(best) : null, alternatives: rest.slice(0, ALTERNATIVES).map(toStop) })
    fromKm = toKm
  }
  days.push({ day: days.length + 1, fromKm, toKm: total, stop: null, alternatives: [] })
  return days
}

/** Google'ın ara durak tavanı. */
export const MAX_WAYPOINTS = 9

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

const coord = (p: { lat: number; lng: number }) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`

/**
 * Google Haritalar yol tarifi adresi: il referans noktaları + (varsa) gece durakları, hat sırasıyla.
 * Tavan aşılırsa uğrak korunur, duraklar eşit aralıklarla seyreltilir.
 */
export function googleRouteUrl(result: RouteResult, days: RouteDay[] = []) {
  const points = result.points
  const origin = points[0]!
  const via = points.slice(1, -1).map((p) => ({ lat: p.lat, lng: p.lng, km: haversineKm(origin, p) }))
  const stops = days.flatMap((d) => d.stop ?? [])
  const room = MAX_WAYPOINTS - via.length
  const kept = stops.length <= room ? stops : Array.from({ length: room }, (_, i) => stops[Math.floor(((i + 0.5) * stops.length) / room)]!)
  const waypoints = [...via, ...kept].sort((a, b) => a.km - b.km)
  const p = new URLSearchParams({ api: "1", origin: coord(origin), destination: coord(points[points.length - 1]!), travelmode: "driving" })
  if (waypoints.length) p.set("waypoints", waypoints.map(coord).join("|"))
  return { url: `https://www.google.com/maps/dir/?${p}`, waypoints: waypoints.length, stops: kept.length }
}

export const directionsUrl = (p: { lat: number; lng: number }) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`
