import { describe, expect, it } from "vitest"
import { CAMP_DESCRIPTION_MIN, isCampIndexable } from "./camp-index"

const bare = { name: "İsimsiz kamp alanı", description: null, ratingCount: 0, reviewCount: 0, coverPhotoUrl: null, photos: [] }

describe("isCampIndexable", () => {
  it("adı olan kamp bilgisi az da olsa girer", () => expect(isCampIndexable({ ...bare, name: "Barış Camping" })).toBe(true))
  it("adsız ve boş kamp girmez", () => {
    expect(isCampIndexable(bare)).toBe(false)
    expect(isCampIndexable({ ...bare, name: "2 tents" })).toBe(false)
  })
  it.each([
    ["puan", { ratingCount: 1 }],
    ["yorum", { reviewCount: 1 }],
    ["kapak", { coverPhotoUrl: "/x.webp" }],
    ["fotoğraf", { photos: [{}] }],
    ["açıklama", { description: "a".repeat(CAMP_DESCRIPTION_MIN) }],
  ])("adsız ama %s varsa girer", (_, extra) => expect(isCampIndexable({ ...bare, ...extra })).toBe(true))
  it("kısa ya da boşlukla uzatılmış açıklama yetmez", () => expect(isCampIndexable({ ...bare, description: `kısa not${" ".repeat(100)}` })).toBe(false))
})
