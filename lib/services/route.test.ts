import { describe, expect, it } from "vitest"

import { listRouteProvinces, listRouteSuggestions, planRoute } from "./route"
import { kmTicks, matchProvinces, pickHighlights, routeHref } from "./route-geometry"
import { parseRouteParams, withGunluk } from "./route-params"
import { groupBySegment } from "./route-segments"
import { ROUTE_SUGGESTIONS } from "./route-suggestions"

describe("parseRouteParams", () => {
  it("parametresiz: boş durum, genişlik 25", () => {
    expect(parseRouteParams({})).toEqual({ status: "empty", form: expect.objectContaining({ widthKm: 25 }) })
  })
  it("geçerli sorgu; boş uğrak yok sayılır", () => {
    const r = parseRouteParams({ nereden: "istanbul", nereye: "antalya", ugrak: "", genislik: "50", ucretsiz: "1" })
    expect(r.status === "ok" && r.query).toMatchObject({ from: "istanbul", to: "antalya", via: undefined, widthKm: 50, free: true })
  })
  it("tanımsız genişlik 25'e düşer", () => {
    expect(parseRouteParams({ nereden: "a", nereye: "b", genislik: "999" }).form.widthKm).toBe(25)
  })
  it.each([
    [{ nereden: "istanbul" }],
    [{ nereden: "istanbul", nereye: "istanbul" }],
    [{ nereden: "İstanbul'; --", nereye: "antalya" }],
    [{ nereden: "istanbul", nereye: "antalya", ugrak: "antalya" }],
    [{ nereden: "istanbul", nereye: "antalya", ugrak: "??" }],
  ])("geçersiz: %o", (sp) => {
    expect(parseRouteParams(sp).status).toBe("invalid")
  })
})

describe("gunluk parametresi", () => {
  const base = { nereden: "istanbul", nereye: "antalya" }
  it("geçerli değer sorguya geçer", () => {
    const r = parseRouteParams({ ...base, gunluk: "250" })
    expect(r.status === "ok" && r.query.gunluk).toBe(250)
  })
  it.each(["", "200", "abc", "-150"])("geçersiz %j yok sayılır", (gunluk) => {
    const r = parseRouteParams({ ...base, gunluk })
    expect(r.status).toBe("ok")
    expect(r.form.gunluk).toBeUndefined()
  })
  it("adrese eklenir ve kaldırılır", () => {
    expect(withGunluk("/rota?nereden=a&nereye=b", 350)).toBe("/rota?nereden=a&nereye=b&gunluk=350")
    expect(withGunluk("/rota?nereden=a&gunluk=350", 150)).toBe("/rota?nereden=a&gunluk=150")
    expect(withGunluk("/rota?nereden=a&gunluk=350")).toBe("/rota?nereden=a")
  })
})

describe("groupBySegment", () => {
  it("100 km dilimleri; son dilim toplam uzunlukta biter", () => {
    const g = groupBySegment([{ alongKm: 0 }, { alongKm: 99.9 }, { alongKm: 250 }, { alongKm: 300 }], 300)
    expect(g.map((s) => [s.fromKm, s.toKm, s.camps.length])).toEqual([[0, 100, 2], [100, 200, 0], [200, 300, 2]])
  })
  it("ardışık boş dilimler birleşir", () => {
    const g = groupBySegment([{ alongKm: 10 }], 430)
    expect(g.map((s) => [s.fromKm, s.toKm, s.camps.length])).toEqual([[0, 100, 1], [100, 430, 0]])
  })
})

// Entegrasyon: yerel DB (il sınırları + kamp verisi yüklü)
describe("planRoute", () => {
  it("istanbul → antalya: koridordaki kamplar hat boyunca sıralı", async () => {
    const plan = (await planRoute({ from: "istanbul", to: "antalya", widthKm: 25 }))!
    expect(plan.points.map((p) => p.slug)).toEqual(["istanbul", "antalya"])
    expect(plan.totalKm).toBeGreaterThan(400)
    expect(plan.totalKm).toBeLessThan(650)
    expect(plan.camps.length).toBeGreaterThan(0)
    const along = plan.camps.map((c) => c.alongKm)
    expect(along).toEqual([...along].sort((a, b) => a - b))
    for (const c of plan.camps) {
      expect(c.offKm).toBeLessThanOrEqual(25)
      expect(c.alongKm).toBeGreaterThanOrEqual(0)
      expect(c.alongKm).toBeLessThanOrEqual(plan.totalKm)
    }
  })

  it("genişlik ve süzgeçler sonucu daraltır", async () => {
    const q = { from: "istanbul", to: "antalya" } as const
    const [narrow, wide, free] = await Promise.all([
      planRoute({ ...q, widthKm: 10 }),
      planRoute({ ...q, widthKm: 50 }),
      planRoute({ ...q, widthKm: 50, free: true }),
    ])
    expect(wide!.camps.length).toBeGreaterThan(narrow!.camps.length)
    expect(free!.camps.every((c) => c.item.fee === "FREE")).toBe(true)
  })

  it("uğrak hattı uzatır", async () => {
    const direct = await planRoute({ from: "istanbul", to: "antalya", widthKm: 10 })
    const via = await planRoute({ from: "istanbul", via: "izmir", to: "antalya", widthKm: 10 })
    expect(via!.points.map((p) => p.slug)).toEqual(["istanbul", "izmir", "antalya"])
    expect(via!.totalKm).toBeGreaterThan(direct!.totalKm)
  })

  it("bilinmeyen il: null", async () => {
    expect(await planRoute({ from: "istanbul", to: "yokboyleil", widthKm: 25 })).toBeNull()
  })

  it("il listesi 81 il, Türkçe sırayla, kamp sayılarıyla", async () => {
    const list = await listRouteProvinces()
    expect(list).toHaveLength(81)
    expect(list.map((p) => p.name)).toEqual([...list.map((p) => p.name)].sort((a, b) => a.localeCompare(b, "tr")))
    expect(list.find((p) => p.slug === "antalya")!.count).toBeGreaterThan(0)
  })

  it("koridor bandı: kenarları hattan seçilen genişlik kadar uzakta", async () => {
    const plan = (await planRoute({ from: "istanbul", to: "antalya", widthKm: 25 }))!
    expect(["Polygon", "MultiPolygon"]).toContain(plan.corridor.type)
    const rings = plan.corridor.type === "Polygon" ? plan.corridor.coordinates : plan.corridor.coordinates.flat()
    const vertices = rings[0]!
    // En yakın hat noktasına uzaklık (düzlemsel yaklaşık, hat 10 km'de bir)
    const dist = ([x, y]: number[]) => {
      let best = Infinity
      for (let i = 1; i < plan.line.length; i++) {
        const k = 111.32 * Math.cos((y! * Math.PI) / 180)
        const [ax, ay] = [(plan.line[i - 1]![0] - x!) * k, (plan.line[i - 1]![1] - y!) * 111.1]
        const [bx, by] = [(plan.line[i]![0] - x!) * k, (plan.line[i]![1] - y!) * 111.1]
        const [dx, dy] = [bx - ax, by - ay]
        const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)))
        best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy))
      }
      return best
    }
    for (const v of vertices) {
      expect(dist(v)).toBeGreaterThan(23.5)
      expect(dist(v)).toBeLessThan(26.5)
    }
  })

  it("öneri sayıları planRoute ile aynı", async () => {
    const list = await listRouteSuggestions()
    expect(list).toHaveLength(ROUTE_SUGGESTIONS.length)
    for (const s of list.slice(0, 3)) {
      const plan = (await planRoute({ from: s.from, via: s.via, to: s.to, widthKm: 25 }))!
      expect(s.count).toBe(plan.camps.length)
      expect(s.totalKm).toBe(plan.totalKm)
    }
  }, 30_000)
})

describe("route-geometry", () => {
  it("Türkçe duyarsız il araması", () => {
    const list = [{ name: "Aydın" }, { name: "Çanakkale" }, { name: "İstanbul" }, { name: "İzmir" }]
    const names = (q: string) => matchProvinces(list, q).map((p) => p.name)
    expect(names("izmir")).toEqual(["İzmir"])
    expect(names("canakkale")).toEqual(["Çanakkale"])
    expect(names("ist")).toEqual(["İstanbul"])
    expect(names("IZ")).toEqual(["İzmir"])
    expect(names("")).toHaveLength(4)
  })
  it("km işaretleri her 100 km'de", () => {
    // 3 derece boylam, ekvator: ~333 km
    const t = kmTicks([[0, 0], [1.5, 0], [3, 0]])
    expect(t.map((x) => x.km)).toEqual([100, 200, 300])
    expect(t[0]!.lng).toBeCloseTo(0.899, 2)
  })
  it("adres: varsayılan genişlik yazılmaz", () => {
    expect(routeHref({ from: "a", to: "b", widthKm: 25 })).toBe("/rota?nereden=a&nereye=b")
    expect(routeHref({ from: "a", via: "c", to: "b", widthKm: 50, free: true })).toBe("/rota?nereden=a&ugrak=c&nereye=b&genislik=50&ucretsiz=1")
  })
  it("öne çıkanlar: notlu/puanlı, hatta yayılmış", () => {
    const c = (alongKm: number, note: string | null, ratingCount = 0) => ({ alongKm, note, item: { ratingCount } })
    const out = pickHighlights([c(5, "a"), c(6, "b", 3), c(50, null), c(90, null, 1)], 100, 2)
    expect(out.map((x) => x.alongKm)).toEqual([6, 90])
  })
})
