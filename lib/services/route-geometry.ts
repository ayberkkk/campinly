/** Rota ekranının saf yardımcıları (istemcide de kullanılır; veritabanı yok). */
import { foldTr } from "@/lib/services/campsite-filters"
import { DEFAULT_ROUTE_WIDTH, type RouteForm } from "@/lib/services/route-params"
import { SEGMENT_KM } from "@/lib/services/route-segments"

type Point = [number, number]

export function routeHref(f: RouteForm): string {
  const p = new URLSearchParams()
  if (f.from) p.set("nereden", f.from)
  if (f.via) p.set("ugrak", f.via)
  if (f.to) p.set("nereye", f.to)
  if (f.widthKm !== DEFAULT_ROUTE_WIDTH) p.set("genislik", String(f.widthKm))
  if (f.tents) p.set("cadir", "1")
  if (f.caravans) p.set("karavan", "1")
  if (f.free) p.set("ucretsiz", "1")
  const qs = p.toString()
  return qs ? `/rota?${qs}` : "/rota"
}

/** Türkçe duyarsız il araması; adı sorguyla başlayanlar önce. */
export function matchProvinces<T extends { name: string }>(list: readonly T[], query: string): T[] {
  const q = foldTr(query)
  if (!q) return [...list]
  const starts: T[] = []
  const contains: T[] = []
  for (const p of list) {
    const name = foldTr(p.name)
    if (name.startsWith(q)) starts.push(p)
    else if (name.includes(q)) contains.push(p)
  }
  return [...starts, ...contains]
}

function haversineKm([aLng, aLat]: Point, [bLng, bLat]: Point): number {
  const rad = Math.PI / 180
  const h = Math.sin(((bLat - aLat) * rad) / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(((bLng - aLng) * rad) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

/** Hat boyunca her `everyKm` için nokta (başlangıç ve bitiş hariç). Hat sık bölünmüş olmalı (10 km). */
export function kmTicks(line: Point[], everyKm = 100): { km: number; lng: number; lat: number }[] {
  const out: { km: number; lng: number; lat: number }[] = []
  let done = 0
  let next = everyKm
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!
    const b = line[i]!
    const d = haversineKm(a, b)
    while (d > 0 && done + d >= next) {
      const t = (next - done) / d
      out.push({ km: next, lng: a[0] + (b[0] - a[0]) * t, lat: a[1] + (b[1] - a[1]) * t })
      next += everyKm
    }
    done += d
  }
  return out
}

/**
 * Hattı `everyKm` uzunluğunda parçalara böler (liste dilimleriyle aynı: parça i, `i * everyKm` km'de başlar).
 * Uzunluklar `totalKm`'ye ölçeklenir; küresel/elipsoit farkı dilim sayısını ve sınırlarını kaydırmaz.
 */
export function sliceRoute(line: Point[], totalKm: number, everyKm = SEGMENT_KM): { fromKm: number; line: Point[] }[] {
  if (line.length < 2 || totalKm <= 0) return []
  const lengths = line.slice(1).map((b, i) => haversineKm(line[i]!, b))
  const sum = lengths.reduce((a, b) => a + b, 0)
  if (sum <= 0) return []
  const scale = totalKm / sum
  const count = Math.max(1, Math.ceil(totalKm / everyKm))
  const out: { fromKm: number; line: Point[] }[] = []
  let part: Point[] = [line[0]!]
  let done = 0
  lengths.forEach((len, i) => {
    const a = line[i]!
    const b = line[i + 1]!
    const d = len * scale
    // Son parça hattın sonuna kadar gider (yuvarlama artığı yeni parça açmaz)
    while (out.length < count - 1 && d > 0 && done + d >= (out.length + 1) * everyKm) {
      const t = ((out.length + 1) * everyKm - done) / d
      const cut: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      part.push(cut)
      out.push({ fromKm: out.length * everyKm, line: part })
      part = [cut]
    }
    const last = part[part.length - 1]!
    if (last[0] !== b[0] || last[1] !== b[1]) part.push(b)
    done += d
  })
  if (part.length > 1) out.push({ fromKm: out.length * everyKm, line: part })
  return out
}

/** Hattı küçük bir SVG kutusuna sığdırır (enlem düzeltmeli); öneri kartındaki çizim. */
export function miniRoute(line: Point[], width: number, height: number, pad: number): Point[] {
  const k = Math.cos((39 * Math.PI) / 180)
  const xs = line.map((p) => p[0] * k)
  const ys = line.map((p) => -p[1])
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const spanX = Math.max(...xs) - minX
  const spanY = Math.max(...ys) - minY
  const s = Math.min((width - 2 * pad) / (spanX || 1), (height - 2 * pad) / (spanY || 1))
  return xs.map((x, i) => [
    Math.round((pad + (width - 2 * pad - spanX * s) / 2 + (x - minX) * s) * 10) / 10,
    Math.round((pad + (height - 2 * pad - spanY * s) / 2 + (ys[i]! - minY) * s) * 10) / 10,
  ])
}

/**
 * "Öne çıkanlar": kaynaklı notu ya da puanı olan kamplar. Hat `max` eşit parçaya bölünür, her parçadan en iyisi
 * alınır (hepsi aynı yerden gelmesin); eksik kalırsa en iyilerden tamamlanır. Sonuç km sırasında.
 */
export function pickHighlights<T extends { alongKm: number; note: string | null; item: { ratingCount: number } }>(camps: T[], totalKm: number, max = 4): T[] {
  const score = (c: T) => (c.note ? 1_000_000 : 0) + c.item.ratingCount
  const ranked = camps.filter((c) => c.note || c.item.ratingCount > 0).sort((a, b) => score(b) - score(a))
  const slot = (c: T) => Math.min(max - 1, Math.floor((c.alongKm / (totalKm || 1)) * max))
  const picked = new Map<number, T>()
  for (const c of ranked) if (!picked.has(slot(c))) picked.set(slot(c), c)
  const out = [...picked.values()]
  for (const c of ranked) if (out.length < max && !out.includes(c)) out.push(c)
  return out.sort((a, b) => a.alongKm - b.alongKm)
}
