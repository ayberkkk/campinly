import { describe, expect, it } from "vitest"
import { formatCount, numberPossessive, placeSummarySentence, provinceLocative } from "./places"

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
