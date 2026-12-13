import { describe, expect, it } from "vitest"
import { formatCount, numberPossessive, placeDetailSentence, placeMetaDescription, placeSummarySentence, provinceLocative } from "./places"

describe("provinceLocative", () => {
  it.each([
    ["Antalya", "Antalya'da"],
    ["Kars", "Kars'ta"],
    ["Muş", "Muş'ta"],
    ["Ağrı", "Ağrı'da"],
    ["Iğdır", "Iğdır'da"],
    ["Kilis", "Kilis'te"],
    ["Ordu", "Ordu'da"],
    ["Tokat", "Tokat'ta"],
    ["Hakkari", "Hakkari'de"],
    ["Rize", "Rize'de"],
    ["Çorum", "Çorum'da"],
  ])("%s → %s", (name, expected) => {
    expect(provinceLocative(name)).toBe(expected)
  })
})

describe("numberPossessive", () => {
  it.each([
    [312, "'si"],
    [140, "'ı"],
    [54, "'ü"],
    [1, "'i"],
    [3, "'ü"],
    [6, "'sı"],
    [10, "'u"],
    [20, "'si"],
    [100, "'ü"],
    [1000, "'i"],
    [776, "'sı"],
  ])("%i → %s", (n, s) => expect(numberPossessive(n)).toBe(s))
})

describe("placeSummarySentence", () => {
  it("tam örnek cümle", () => {
    expect(placeSummarySentence("Antalya", { total: 776, free: 312, caravan: 140, rated: 54 }, "Antalya'da")).toBe(
      "Antalya'da 776 kayıtlı kamp ve karavan alanı var; 312'si ücretsiz, 140'ı karavana uygun. Puan ortalaması olan 54 alan.",
    )
  })
  it("sayısı 0 olan parça düşer", () => {
    expect(placeSummarySentence("Kars", { total: 12, free: 0, caravan: 2, rated: 0 }, "Kars'ta")).toBe(
      "Kars'ta 12 kayıtlı kamp ve karavan alanı var; 2'si karavana uygun.",
    )
    expect(placeSummarySentence("Kars", { total: 5, free: 0, caravan: 0, rated: 0 }, "Kars'ta")).toBe("Kars'ta 5 kayıtlı kamp ve karavan alanı var.")
  })
  it("boş yerde", () => {
    expect(placeSummarySentence("Kars", { total: 0, free: 0, caravan: 0, rated: 0 }, "Kars'ta")).toBe("Kars'ta henüz kayıtlı kamp ya da karavan alanı yok.")
  })
  it("binlik ayraç", () => {
    expect(formatCount(1234)).toBe("1.234")
  })
})

describe("placeDetailSentence / placeMetaDescription", () => {
  const base = { total: 633, free: 328, caravan: 19, rated: 0 }
  const districts = [{ name: "Marmaris", count: 267 }, { name: "Fethiye", count: 127 }, { name: "Datça", count: 104 }, { name: "Ula", count: 5 }]
  it("tam metin", () =>
    expect(placeDetailSentence({ ...base, sea: 210, forest: 300, shower: 12, power: 20 }, districts)).toBe(
      "Alanların 210'u deniz kıyısında, 300'ü orman içinde. 12 alanda duş, 20 alanda elektrik olduğu kayıtlı. En çok alan Marmaris (267), Fethiye (127) ve Datça (104) ilçelerinde.",
    ))
  it("bilgi yoksa boş; az ilçede ilçe cümlesi yok", () => {
    expect(placeDetailSentence(base)).toBe("")
    expect(placeDetailSentence({ ...base, sea: 0, forest: 1 }, districts.slice(0, 3))).toBe("Alanların 1'i orman içinde.")
  })
  it("açıklama 160 karakteri aşmaz", () => {
    expect(placeMetaDescription("Kars'ta 5 alan var. Fazlası.", "")).toBe("Kars'ta 5 alan var.")
    const out = placeMetaDescription("Kars'ta 5 alan var.", `${"a".repeat(150)}. Kısa.`)
    expect(out).toBe("Kars'ta 5 alan var. Kısa.")
  })
})
