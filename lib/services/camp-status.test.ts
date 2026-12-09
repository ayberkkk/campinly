/** Entegrasyon testi: dev DB gerekir. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { getCampStatus, setFavorite, setStayed } from "./camp-status"
import { listUserCampsites } from "./campsites"

const tag = `cstest-${Date.now()}`
let campsiteId = ""
const userIds: string[] = []

beforeAll(async () => {
  campsiteId = (await prisma.campsite.create({ data: { slug: tag, name: tag, kind: "CAMP_SITE", status: "PUBLISHED", source: "USER", fee: "UNKNOWN" } })).id
  await prisma.$executeRaw`UPDATE "Campsite" SET "location" = ST_SetSRID(ST_MakePoint(30.5, 36.8), 4326)::geography WHERE "id" = ${campsiteId}`
  for (const n of ["a", "b"]) {
    const u = await prisma.user.create({ data: { email: `${tag}-${n}@test.local`, username: `cs${Date.now().toString(36)}${n}`, displayName: `Test ${n}`, emailVerified: new Date() } })
    userIds.push(u.id)
  }
})

afterAll(async () => {
  await prisma.campsite.deleteMany({ where: { id: campsiteId } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
  await prisma.$disconnect()
})

describe("camp-status servisi", () => {
  it("favori aç/kapat tekrarlanabilir (idempotent)", async () => {
    await setFavorite(userIds[0], campsiteId, true)
    await setFavorite(userIds[0], campsiteId, true)
    expect((await getCampStatus(userIds[0], campsiteId)).favorite).toBe(true)
    await setFavorite(userIds[0], campsiteId, false)
    await setFavorite(userIds[0], campsiteId, false)
    expect((await getCampStatus(userIds[0], campsiteId)).favorite).toBe(false)
  })
  it("kamp yaptım işareti stayCount'u doğru tutar", async () => {
    await setStayed(userIds[0], campsiteId, true)
    await setStayed(userIds[0], campsiteId, true)
    await setStayed(userIds[1], campsiteId, true)
    expect((await prisma.campsite.findUniqueOrThrow({ where: { id: campsiteId } })).stayCount).toBe(2)
    await setStayed(userIds[0], campsiteId, false)
    expect((await prisma.campsite.findUniqueOrThrow({ where: { id: campsiteId } })).stayCount).toBe(1)
    expect((await getCampStatus(userIds[1], campsiteId)).stayed).toBe(true)
  })
  it("listUserCampsites yalnızca o üyenin kayıtlarını ve yalnızca yayındaki kampları döndürür", async () => {
    await setFavorite(userIds[0], campsiteId, true)
    const favs = await listUserCampsites(userIds[0], "favorite")
    expect(favs.map((c) => c.id)).toEqual([campsiteId])
    expect(favs[0]).toMatchObject({ slug: tag, lat: 36.8, lng: 30.5 })
    expect(await listUserCampsites(userIds[1], "favorite")).toEqual([])
    expect((await listUserCampsites(userIds[1], "stayed")).map((c) => c.id)).toEqual([campsiteId])
    expect(await listUserCampsites(userIds[0], "stayed")).toEqual([])

    await prisma.campsite.update({ where: { id: campsiteId }, data: { status: "HIDDEN" } })
    expect(await listUserCampsites(userIds[0], "favorite")).toEqual([])
    await prisma.campsite.update({ where: { id: campsiteId }, data: { status: "PUBLISHED" } })
  })
})
