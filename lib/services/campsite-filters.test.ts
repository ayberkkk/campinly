import { describe, expect, it } from "vitest"
import { foldTr, parseCampsiteFilters, serializeCampsiteFilters, type CampsiteFilters } from "./campsite-filters"

const roundTrip = (f: CampsiteFilters) => parseCampsiteFilters(serializeCampsiteFilters(f))

describe("parseCampsiteFilters", () => {
  it("tüm parametreleri ayrıştırır", () => {
    const f = parseCampsiteFilters({
      il: "mugla", ilce: "fethiye", ucret: "ucretsiz", cadir: "1", karavan: "1", olanak: "su,elektrik,dus,wc,evcil,deniz,orman",
      puan: "4", q: "Kabak", bbox: "28,36,29.5,37", yakin: "36.4,30.5", yaricap: "25", sirala: "mesafe", sayfa: "3", boyut: "12",
    })
    expect(f).toEqual({
      il: "mugla", ilce: "fethiye", fee: "free", tents: true, caravans: true,
      amenities: ["water", "electricity", "shower", "toilet", "pets", "nearSea", "forested"],
      minRating: 4, q: "Kabak", bbox: [28, 36, 29.5, 37], near: { lat: 36.4, lng: 30.5, radiusKm: 25 }, sort: "distance", page: 3, pageSize: 12,
    })
  })
  it("URLSearchParams ve dizi değerleri kabul eder", () => {
    expect(parseCampsiteFilters(new URLSearchParams("il=antalya&ucret=ucretli"))).toEqual({ il: "antalya", fee: "paid" })
    expect(parseCampsiteFilters({ il: ["izmir", "mugla"] })).toEqual({ il: "izmir" })
  })
  it("hatalı değerleri yok sayar (fırlatmaz)", () => {
    const f = parseCampsiteFilters({
      il: "Mu ğla!", ilce: "../etc", ucret: "bedava", cadir: "evet", karavan: "0", olanak: "xx,yy", puan: "9", bbox: "1,2,3", yakin: "abc,def",
      yaricap: "-5", sirala: "rastgele", sayfa: "0", boyut: "abc",
    })
    expect(f).toEqual({})
  })
  it("sınır dışı koordinatlar ve ters bbox reddedilir", () => {
    expect(parseCampsiteFilters({ yakin: "91,30" })).toEqual({})
    expect(parseCampsiteFilters({ yakin: "36,181" })).toEqual({})
    expect(parseCampsiteFilters({ bbox: "30,36,29,37" })).toEqual({})
    expect(parseCampsiteFilters({ bbox: "28,36,29,95" })).toEqual({})
  })
  it("mesafe sıralaması yalnızca yakin varken geçerli", () => {
    expect(parseCampsiteFilters({ sirala: "mesafe" })).toEqual({})
    expect(parseCampsiteFilters({ sirala: "mesafe", yakin: "36,30" }).sort).toBe("distance")
  })
  it("yaricap yalnızca yakin ile; üst sınır uygulanır", () => {
    expect(parseCampsiteFilters({ yaricap: "20" })).toEqual({})
    expect(parseCampsiteFilters({ yakin: "36,30", yaricap: "9999" })).toEqual({ near: { lat: 36, lng: 30 } })
  })
  it("olanak tekrarları ve büyük harf; sıra kanonik", () => {
    expect(parseCampsiteFilters({ olanak: "ORMAN, su ,su,wc" }).amenities).toEqual(["water", "toilet", "forested"])
  })
  it("q kırpılır, boşluklar sadeleşir, uzunluk sınırlanır", () => {
    expect(parseCampsiteFilters({ q: "  Çıralı   Kamp " }).q).toBe("Çıralı Kamp")
    expect(parseCampsiteFilters({ q: "x".repeat(500) }).q).toHaveLength(100)
    expect(parseCampsiteFilters({ q: "   " }).q).toBeUndefined()
  })
  it("sayfa boyutu 60 ile sınırlı", () => {
    expect(parseCampsiteFilters({ boyut: "500" }).pageSize).toBe(60)
  })
})

describe("serializeCampsiteFilters", () => {
  it("kanonik sıra ve Türkçe adlar", () => {
    const sp = serializeCampsiteFilters({ q: "Kabak", il: "mugla", tents: true, amenities: ["forested", "water"], fee: "paid", page: 2 })
    expect(sp.toString()).toBe("il=mugla&ucret=ucretli&cadir=1&olanak=su%2Corman&q=Kabak&sayfa=2")
  })
  it("sayfa 1 ve boş olanak yazılmaz", () => {
    expect(serializeCampsiteFilters({ page: 1, amenities: [] }).toString()).toBe("")
  })
  it("distance sıralaması near olmadan yazılmaz", () => {
    expect(serializeCampsiteFilters({ sort: "distance" }).toString()).toBe("")
  })
})

describe("round-trip", () => {
  const cases: CampsiteFilters[] = [
    {},
    { il: "antalya", ilce: "kemer" },
    { fee: "free", tents: true, caravans: true, minRating: 3 },
    { amenities: ["water", "pets", "nearSea"], q: "Çıralı", sort: "name" },
    { bbox: [26.1, 36.2, 44.8, 42.1], sort: "reviews", page: 4 },
    { near: { lat: 36.419, lng: 29.113, radiusKm: 12.5 }, sort: "distance", pageSize: 24 },
    { near: { lat: 36.419, lng: 29.113 }, sort: "rating" },
    { q: "İğneada & Kıyıköy / 100%", sort: "name" },
  ]
  for (const c of cases) it(JSON.stringify(c), () => expect(roundTrip(c)).toEqual(c))
  it("parse -> serialize -> parse kararlı", () => {
    const raw = { il: "mugla", olanak: "orman,su", ucret: "ucretsiz", sayfa: "2", puan: "5" }
    const once = parseCampsiteFilters(raw)
    expect(parseCampsiteFilters(serializeCampsiteFilters(once))).toEqual(once)
  })
})

describe("foldTr", () => {
  it("Türkçe harfleri katlar", () => {
    expect(foldTr("İğneada")).toBe("igneada")
    expect(foldTr("Çıralı")).toBe("cirali")
    expect(foldTr("ÇIRALI")).toBe("cirali")
    expect(foldTr("Şile Ağva")).toBe("sile agva")
    expect(foldTr("  Kabak   Koyu ")).toBe("kabak koyu")
    expect(foldTr("Iğdır")).toBe("igdir")
  })
})

describe("acik (açık olunan ay)", () => {
  it("1-12 ve bu-ay ayrıştırılır, gidip gelir", () => {
    expect(parseCampsiteFilters({ acik: "bu-ay" })).toEqual({ openMonth: "now" })
    expect(parseCampsiteFilters({ acik: "12" })).toEqual({ openMonth: 12 })
    expect(serializeCampsiteFilters({ openMonth: "now" }).toString()).toBe("acik=bu-ay")
    expect(roundTrip({ openMonth: 1 })).toEqual({ openMonth: 1 })
  })
  it("geçersiz değer yok sayılır", () => {
    for (const acik of ["0", "13", "-1", "01", "1.5", "yaz"]) expect(parseCampsiteFilters({ acik })).toEqual({})
  })
})
