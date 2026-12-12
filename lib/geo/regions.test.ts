import { describe, expect, it } from "vitest"

import { REGIONS, regionBySlug, regionOfProvince } from "@/lib/geo/regions"
import { parseCampsiteFilters, serializeCampsiteFilters } from "@/lib/services/campsite-filters"

describe("bölgeler", () => {
  it("81 ilin her biri tam bir bölgededir", () => {
    const all = REGIONS.flatMap((r) => [...r.provinces] as string[])
    expect(all).toHaveLength(81)
    expect(new Set(all).size).toBe(81)
  })
  it("slug ve il ile bulunur", () => {
    expect(regionBySlug("ege")?.name).toBe("Ege")
    expect(regionOfProvince("mugla")?.slug).toBe("ege")
    expect(regionOfProvince(undefined)).toBeUndefined()
  })
  it("bolge parametresi doğrulanır ve geri yazılır", () => {
    expect(parseCampsiteFilters({ bolge: "ege" })).toEqual({ region: "ege" })
    expect(parseCampsiteFilters({ bolge: "atlantis" })).toEqual({})
    expect(serializeCampsiteFilters({ region: "ege", tents: true }).toString()).toBe("bolge=ege&cadir=1")
  })
})
