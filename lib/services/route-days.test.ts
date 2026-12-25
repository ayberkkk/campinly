import { describe, expect, it } from "vitest"

import type { RouteCamp, RouteResult } from "./route"
import { googleRouteUrl, planRouteDays } from "./route-days"

type Extra = { note?: string; rating?: [number, number]; facilities?: boolean; off?: number }

function camp(slug: string, alongKm: number, o: Extra = {}): RouteCamp {
  const has = o.facilities ? true : null
  return {
    alongKm,
    offKm: o.off ?? 5,
    note: o.note ?? null,
    item: {
      id: slug,
      slug,
      name: `${slug} Kamp`,
      kind: "CAMP_SITE",
      lat: 39,
      lng: 30 + alongKm / 1000,
      fee: "UNKNOWN",
      amenities: { water: has, electricity: has, shower: has, toilet: null, pets: null, nearSea: null, forested: null },
      tentsAllowed: null,
      caravansAllowed: null,
      ratingAvg: o.rating?.[0] ?? null,
      ratingCount: o.rating?.[1] ?? 0,
      reviewCount: 0,
      stayCount: 0,
      coverPhotoUrl: null,
    },
  }
}

const result = (totalKm: number, camps: RouteCamp[]): RouteResult => ({
  points: [
    { slug: "a", name: "A", lat: 41, lng: 29 },
    { slug: "b", name: "B", lat: 37, lng: 30 },
  ],
  totalKm,
  line: [],
  corridor: { type: "Polygon", coordinates: [] },
  camps,
  truncated: false,
})

describe("planRouteDays", () => {
  it("pencere içindeki en iyi kampı seçer: not, puan, olanak", () => {
    const [first] = planRouteDays(result(500, [camp("sade", 250), camp("notlu", 260, { note: "Not", facilities: true }), camp("puanli", 240, { rating: [4.5, 200] }), camp("erken", 100, { note: "Not" })]), 250)
    expect(first).toMatchObject({ day: 1, fromKm: 0, toKm: 260, stop: { slug: "notlu", km: 260 } })
    expect(first!.alternatives.map((a) => a.slug)).toEqual(["puanli", "sade"])
  })

  it("sonraki gün seçilen kamptan başlar; son gün varışta biter ve durağı yoktur", () => {
    const days = planRouteDays(result(700, [camp("bir", 270), camp("iki", 500), camp("uc", 690)]), 250)
    expect(days.map((d) => [d.day, d.fromKm, d.toKm, d.stop?.slug ?? null])).toEqual([
      [1, 0, 270, "bir"],
      [2, 270, 500, "iki"],
      [3, 500, 700, null],
    ])
  })

  it("kalan yol üst sınıra sığıyorsa tek gün", () => {
    expect(planRouteDays(result(270, [camp("x", 200)]), 250)).toEqual([{ day: 1, fromKm: 0, toKm: 270, stop: null, alternatives: [] }])
  })

  it("son güne birkaç km bırakan durak seçilmez (276 km / 250)", () => {
    const days = planRouteDays(result(276, [camp("dipte", 270, { note: "Not" }), camp("erken", 180)]), 250)
    expect(days.map((d) => [d.fromKm, d.toKm, d.stop?.slug ?? null])).toEqual([
      [0, 180, "erken"],
      [180, 276, null],
    ])
    const none = planRouteDays(result(276, [camp("dipte", 270)]), 250)
    expect(none[0]!.stop).toBeNull()
    expect(276 - none[0]!.toKm).toBeGreaterThanOrEqual(75)
  })

  it("pencere boşsa öncesindeki en yakın kamp", () => {
    const [first] = planRouteDays(result(600, [camp("uzak", 120), camp("yakin", 180)]), 250)
    expect(first).toMatchObject({ toKm: 180, stop: { slug: "yakin" } })
  })

  it("uygun kamp yoksa boş durak; gün hedef km'de biter ve plan ilerler", () => {
    const days = planRouteDays(result(800, [camp("basta", 30)]), 250)
    expect(days.map((d) => [d.fromKm, d.toKm, d.stop])).toEqual([
      [0, 250, null],
      [250, 500, null],
      [500, 725, null],
      [725, 800, null],
    ])
  })

  it("yalnızca süzgeçten geçen (sonuçtaki) kamplar kullanılır; sıra değişse de sonuç aynı", () => {
    const camps = [camp("b", 250), camp("a", 250), camp("c", 255)]
    const x = planRouteDays(result(500, camps), 250)
    const y = planRouteDays(result(500, [...camps].reverse()), 250)
    expect(x).toEqual(y)
    expect(x[0]!.stop!.slug).toBe("a")
    const filtered = planRouteDays(result(500, camps.filter((c) => c.item.slug === "c")), 250)
    expect(filtered[0]!.stop!.slug).toBe("c")
    expect(filtered[0]!.alternatives).toEqual([])
  })
})

describe("googleRouteUrl", () => {
  it("duraksız: başlangıç ve varış", () => {
    const { url, waypoints } = googleRouteUrl(result(500, []))
    const p = new URL(url).searchParams
    expect([p.get("origin"), p.get("destination"), p.get("travelmode"), waypoints]).toEqual(["41.00000,29.00000", "37.00000,30.00000", "driving", 0])
    expect(p.has("waypoints")).toBe(false)
  })
  it("en çok 9 ara durak; uğrak korunur", () => {
    const r = result(3000, Array.from({ length: 20 }, (_, i) => camp(`k${i}`, 150 * (i + 1))))
    r.points.splice(1, 0, { slug: "v", name: "V", lat: 39, lng: 33 })
    const out = googleRouteUrl(r, planRouteDays(r, 150))
    const list = new URL(out.url).searchParams.get("waypoints")!.split("|")
    expect(list).toHaveLength(9)
    expect(out.stops).toBe(8)
    expect(list).toContain("39.00000,33.00000")
  })
})
