/** Entegrasyon testi: seed edilmiş dev DB gerekir (npm run db:seed). */
import { afterAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { campsitesInBbox, getCampsiteCoords, nearbyCampsites, setCampsiteLocation } from "@/lib/geo"

afterAll(() => prisma.$disconnect())

describe("lib/geo", () => {
  it("nearby: Olimpos çevresinde mesafeye göre sıralı döner", async () => {
    // OSM içe aktarmasından sonra yakında başka kayıtlar da var; seed kaydı sonuçlarda ve sıra artan olmalı.
    const res = await nearbyCampsites(36.4, 30.48, 10, 50)
    expect(res.length).toBeGreaterThanOrEqual(2)
    expect(res.map((r) => r.slug)).toContain("olimpos-kamp-bolgesi")
    const d = res.map((r) => r.distanceM)
    // KNN (<->) küre yaklaşımı kullanır: metre altı farklar sıralamayı bozabilir.
    expect(d.every((x, i) => i === 0 || x >= d[i - 1] - 5)).toBe(true)
    expect(res.every((r) => r.distanceM <= 10_000)).toBe(true)
    expect(typeof res[0].lat).toBe("number")
  })

  it("nearby: yarıçap dışını getirmez", async () => {
    expect(await nearbyCampsites(39.0, 35.0, 5)).toEqual([])
  })

  it("bbox: Muğla civarı kutu yalnızca içindekileri döndürür", async () => {
    const res = await campsitesInBbox({ west: 28, south: 36, east: 29.6, north: 37.2 })
    const slugs = res.map((r) => r.slug)
    expect(slugs).toContain("kabak-koyu-kamp-alani")
    expect(slugs).toContain("akyaka-gokova-kamp-alani")
    expect(slugs).not.toContain("olimpos-kamp-bolgesi")
    expect(res.every((r) => r.lat >= 36 && r.lat <= 37.2 && r.lng >= 28 && r.lng <= 29.6)).toBe(true)
  })

  it("setCampsiteLocation + getCampsiteCoords gidiş-dönüş; geçersiz koordinat reddedilir", async () => {
    const c = await prisma.campsite.findUniqueOrThrow({ where: { slug: "foca-sahil-kamp-alani" } })
    const before = (await getCampsiteCoords([c.id])).get(c.id)!
    await setCampsiteLocation(c.id, { lat: before.lat, lng: before.lng })
    const after = (await getCampsiteCoords([c.id])).get(c.id)!
    expect(after.lat).toBeCloseTo(before.lat, 6)
    await expect(setCampsiteLocation(c.id, { lat: 120, lng: 0 })).rejects.toThrow(RangeError)
  })

  it("SQL enjeksiyonu: parametreler bağlanır", async () => {
    // @ts-expect-error bilerek yanlış tip
    await expect(nearbyCampsites("1; DROP TABLE \"Campsite\"", 30, 5)).rejects.toThrow()
    expect(await prisma.campsite.count()).toBeGreaterThan(0)
  })
})
