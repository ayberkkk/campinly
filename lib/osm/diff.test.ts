import { describe, expect, it } from "vitest"
import { allocateSlug, diffMapped, stableStringify } from "./diff"
import { mapOsmTags } from "./tags"

const mapped = mapOsmTags({ tourism: "camp_site", name: "Kamp", fee: "yes", shower: "yes" })

describe("diffMapped", () => {
  it("yalnızca değişen alanları döndürür", () => {
    const existing = { ...mapped, fee: "FREE" as const }
    expect(diffMapped(existing, mapped, [])).toEqual({ fee: "PAID" })
  })
  it("değişiklik yoksa boş", () => {
    expect(diffMapped({ ...mapped }, mapped, [])).toEqual({})
  })
  it("lockedFields'taki alanlara dokunmaz", () => {
    const existing = { ...mapped, fee: "FREE" as const, hasShower: false, name: "Elle düzeltilmiş" }
    expect(diffMapped(existing, mapped, ["fee", "name"])).toEqual({ hasShower: true })
  })
  it("null -> değer ve değer -> null değişimini yakalar", () => {
    expect(diffMapped({ ...mapped, hasShower: null }, mapped, [])).toEqual({ hasShower: true })
    expect(diffMapped({ ...mapped, website: "https://x.com/" }, mapped, [])).toEqual({ website: null })
  })
})

describe("stableStringify", () => {
  it("anahtar sırasına bağlı değil", () => {
    expect(stableStringify({ a: 1, b: { c: 2, d: [1, 2] } })).toBe(stableStringify({ b: { d: [1, 2], c: 2 }, a: 1 }))
    expect(stableStringify({ a: 1 })).not.toBe(stableStringify({ a: 2 }))
  })
})

describe("allocateSlug", () => {
  it("çakışmada il, sonra osm kimliği ekler", () => {
    const taken = new Set<string>()
    expect(allocateSlug("kamp", taken, { provinceSlug: "mugla", osmType: "node", osmId: 1 })).toBe("kamp")
    expect(allocateSlug("kamp", taken, { provinceSlug: "mugla", osmType: "node", osmId: 2 })).toBe("kamp-mugla")
    expect(allocateSlug("kamp", taken, { provinceSlug: "mugla", osmType: "way", osmId: 3 })).toBe("kamp-w3")
    expect(allocateSlug("", taken, { osmType: "node", osmId: 4 })).toBe("kamp-alani")
  })
})
