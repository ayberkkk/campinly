import { describe, expect, it } from "vitest"
import { blogPostKeywords, campKeywords, keywordList, placeKeywords, SITE_KEYWORDS } from "./keywords"

describe("meta keywords", () => {
  it("küçük harf (Türkçe), tekrar ve boşları atar, en çok 10", () => {
    expect(keywordList(["İzmir Kamp", "izmir kamp", "", null, false, "  Çeşme   kamp "])).toEqual(["izmir kamp", "çeşme kamp"])
    expect(keywordList(Array.from({ length: 20 }, (_, i) => `k${i}`))).toHaveLength(10)
    expect(SITE_KEYWORDS.length).toBeGreaterThan(3)
  })

  it("il sayfası yalnız kayıtlı özellikleri ekler", () => {
    const k = placeKeywords("İzmir", { total: 137, free: 77, caravan: 7, rated: 0, sea: 38, forest: 0 })
    expect(k).toContain("izmir kamp alanları")
    expect(k).toContain("izmir ücretsiz kamp alanları")
    expect(k).toContain("izmir deniz kenarı kamp")
    expect(k).not.toContain("izmir orman kampı")
    expect(placeKeywords("Artvin", { total: 3, free: 0, caravan: 0, rated: 0 })).not.toContain("artvin karavan parkı")
  })

  it("ilçe sayfası il adını da içerir", () => {
    expect(placeKeywords("Sarıyer", { total: 4, free: 0, caravan: 0, rated: 0 }, "İstanbul")).toEqual(expect.arrayContaining(["istanbul sarıyer kamp", "istanbul kamp alanları"]))
  })

  it("adsız kampın üretilmiş adı yazılmaz; ad ve yer yazılır", () => {
    const named = campKeywords({ name: "Kaya Camp", unnamed: false, kind: "kamp alanı", free: true, province: { name: "Muğla" }, district: { name: "Fethiye" } })
    expect(named.slice(0, 2)).toEqual(["kaya camp", "kaya camp fethiye"])
    expect(named).toContain("fethiye ücretsiz kamp")
    const anon = campKeywords({ name: "Kemer'de kamp alanı", unnamed: true, kind: "kamp alanı", free: false, province: { name: "Antalya" }, district: { name: "Kemer" } })
    expect(anon).not.toContain("kemer'de kamp alanı")
    expect(anon[0]).toBe("kemer kamp alanı")
  })

  it("blog: başlığın ilk cümleciği ve konu", () => {
    expect(blogPostKeywords("Bolu'da kamp: Yedigöller, Abant ve yaylalar için rehber", "Rotalar")).toEqual(["bolu'da kamp", "rotalar", "rotalar kamp", "kamp rehberi"])
  })
})
