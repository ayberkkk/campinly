/** Entegrasyon testi: dev DB gerekir. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { currentMonthInIstanbul } from "@/lib/open-months"
import { getMapPoints, searchCampsites } from "./campsites"

const slug = "test-acik-ay-kampi"
const q = "Zzq Açık Ay"
const found = async (openMonth: number | "now") => (await searchCampsites({ q, openMonth })).items.map((i) => i.slug)

async function setMonths(openMonths: number[]) {
  await prisma.campsite.update({ where: { slug }, data: { openMonths } })
}

beforeAll(async () => {
  await prisma.campsite.deleteMany({ where: { slug } })
  const c = await prisma.campsite.create({ data: { slug, name: `${q} Kampı`, source: "USER", status: "PUBLISHED", lockedFields: [] } })
  await prisma.$executeRaw`UPDATE "Campsite" SET "location" = ST_SetSRID(ST_MakePoint(30, 37), 4326)::geography WHERE "id" = ${c.id}`
})
afterAll(async () => {
  await prisma.campsite.deleteMany({ where: { slug } })
  await prisma.$disconnect()
})

describe("searchCampsites: openMonth", () => {
  it("sezonu bilinmeyen kamp süzgeçte çıkmaz", async () => {
    await setMonths([])
    expect(await found(6)).not.toContain(slug)
  })
  it("yalnızca listedeki ayda çıkar", async () => {
    await setMonths([4, 5, 6])
    expect(await found(5)).toContain(slug)
    expect(await found(11)).not.toContain(slug)
  })
  it("bu-ay Türkiye saatindeki aya göre; harita noktaları da süzülür", async () => {
    await setMonths([currentMonthInIstanbul()])
    expect(await found("now")).toContain(slug)
    const points = await getMapPoints({ q, openMonth: "now", near: { lat: 37, lng: 30 } })
    expect(points.features.map((f) => f.properties.slug)).toContain(slug)
  })
})
