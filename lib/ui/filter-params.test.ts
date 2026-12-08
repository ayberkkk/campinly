import { describe, expect, it } from "vitest"

import { activeFilterCount, filtersFromSearch, filtersToParams, type FilterState } from "./filter-params"

describe("filter-params (UI durumu <-> URL)", () => {
  const full: FilterState = {
    il: "mugla",
    ilce: "fethiye",
    fee: "free",
    tents: true,
    caravans: true,
    amenities: ["water", "electricity", "shower", "toilet", "pets", "nearSea", "forested"],
    minRating: 4,
    q: "Kabak",
    sort: "reviews",
  }
  it("gidiş-dönüş kayıpsız", () => {
    const back = filtersFromSearch(filtersToParams(full))
    expect(back).toEqual(full)
  })
  it("ilçe il olmadan yok sayılır, bbox/sayfa UI durumuna girmez", () => {
    const f = filtersFromSearch(new URLSearchParams("ilce=fethiye&bbox=28,36,29,37&sayfa=3"))
    expect(f).toEqual({ amenities: [] , il: undefined, ilce: undefined, fee: undefined, tents: undefined, caravans: undefined, minRating: undefined, q: undefined, sort: undefined })
    expect(filtersToParams(f).toString()).toBe("")
  })
  it("olanak kodları kanonik sırada", () => {
    expect(filtersToParams({ amenities: ["forested", "water"] }).get("olanak")).toBe("su,orman")
  })
  it("etkin filtre sayısı", () => {
    expect(activeFilterCount(full)).toBe(1 + 1 + 1 + 1 + 7 + 1 + 1)
  })
})
