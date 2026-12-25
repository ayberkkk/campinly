import { describe, expect, it } from "vitest"

import { provinceAt, provinceAtSchema } from "./province-at"

describe("provinceAtSchema", () => {
  it("Türkiye kutusu dışı ve sayı olmayan girdi reddedilir", () => {
    expect(provinceAtSchema.safeParse({ lat: 52.5, lng: 13.4 }).success).toBe(false)
    expect(provinceAtSchema.safeParse({ lat: "39", lng: 32 }).success).toBe(false)
    expect(provinceAtSchema.safeParse({ lat: NaN, lng: 32 }).success).toBe(false)
    expect(provinceAtSchema.safeParse({ lat: 39.9, lng: 32.85 }).success).toBe(true)
  })
})

// Entegrasyon: yerel DB (il sınırları yüklü)
describe("provinceAt", () => {
  it.each([
    [39.93, 32.85, "ankara"],
    [36.89, 30.7, "antalya"],
    [41.01, 28.97, "istanbul"],
    // Kıyı açığı: hiçbir il içermez, sınır içindeyse en yakını
    [36.6, 30.75, "antalya"],
  ])("%f, %f → %s", async (lat, lng, slug) => {
    expect((await provinceAt(lat, lng))?.slug).toBe(slug)
  })
  it("yurt dışı (Tiflis): tavanın ötesinde null", async () => {
    expect(await provinceAt(41.72, 44.79)).toBeNull()
  })
})
