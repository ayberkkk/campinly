import { describe, expect, it } from "vitest"

import { listRouteProvinces, planRoute } from "./route"
import { parseRouteParams } from "./route-params"
import { groupBySegment } from "./route-segments"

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

describe("groupBySegment", () => {
  it("100 km dilimleri; boş dilim atlanır, son dilim toplam uzunlukta biter", () => {
    const g = groupBySegment([{ alongKm: 0 }, { alongKm: 99.9 }, { alongKm: 250 }, { alongKm: 300 }], 300)
    expect(g.map((s) => [s.fromKm, s.toKm, s.camps.length])).toEqual([[0, 100, 2], [200, 300, 2]])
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

  it("il listesi 81 il, Türkçe sırayla", async () => {
    const list = await listRouteProvinces()
    expect(list).toHaveLength(81)
    expect(list.map((p) => p.name)).toEqual([...list.map((p) => p.name)].sort((a, b) => a.localeCompare(b, "tr")))
  })
})
