import { describe, expect, it } from "vitest"
import { campTitle, isLowQualityName, isUnnamed, locative } from "./display-name"

describe("isLowQualityName", () => {
  it.each(["1", "1500", "1 tent", "1 tent, not very good", "2 tents", "3tents", "5 tents", "2-3 места", "Поляна", "Кемпинг", "بيت فارس", "Place for 2 tents, possible to make fire", "camping with fireplace. max 2-3 tents", "One tent", "Not sure that it is accessible", "wild camping", "Camp", "camp", "Wild Camping Spot", "   ", "Camp Место под палатку", "Лагерь Camp"])(
    "çöp: %s",
    (n) => expect(isLowQualityName(n)).toBe(true),
  )
  it.each(["Kabak Koyu Camping", "Olimpos Kamp Bölgesi", "Ayder Yaylası", "Çatköy", "Özdere", "Işıklar Kampı", "İğneada durak-1", "1. Öküz Yatağı", "100. Yıl Plajı", "Camp 2", "Phase 1", "Tent Camp Kabak", "Şahin Çadır Kamp", "Düden Şelalesi", "Forest", "Big!", "Garden Camping - Kamp Alani 500 лир", "Sahil Camp Пляж"])(
    "gerçek ad: %s",
    (n) => expect(isLowQualityName(n)).toBe(false),
  )
})

describe("locative", () => {
  it.each([["Konyaaltı", "Konyaaltı'nda"], ["Kuşadası", "Kuşadası'nda"], ["Marmaraereğlisi", "Marmaraereğlisi'nde"], ["Kocaeli", "Kocaeli'nde"], ["Kırklareli", "Kırklareli'nde"], ["Demirözü", "Demirözü'nde"], ["Tunceli", "Tunceli'de"], ["Ağrı", "Ağrı'da"], ["Fethiye", "Fethiye'de"], ["Kaş", "Kaş'ta"]])(
    "%s → %s",
    (p, out) => expect(locative(p)).toBe(out),
  )
})

describe("isUnnamed / campTitle", () => {
  it("yer tutucu ve çöp adlar adsız sayılır", () => {
    expect(isUnnamed("İsimsiz kamp alanı")).toBe(true)
    expect(isUnnamed("2 tents")).toBe(true)
    expect(isUnnamed("Ayder Yaylası")).toBe(false)
  })
  it("çöp ad için üretilmiş başlık döner", () => {
    expect(campTitle({ name: "1500", kind: "CAMP_SITE", district: { name: "Kaş" } })).toEqual({ title: "Kaş'ta kamp alanı", unnamed: true })
    expect(campTitle({ name: "Ayder Yaylası", kind: "CAMP_SITE" })).toEqual({ title: "Ayder Yaylası", unnamed: false })
  })
})
