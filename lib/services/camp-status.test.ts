/** Entegrasyon testi: dev DB gerekir. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { getCampStatus, setFavorite, setStayed } from "./camp-status"

const tag = `cstest-${Date.now()}`
let campsiteId = ""
const userIds: string[] = []

beforeAll(async () => {
  campsiteId = (await prisma.campsite.create({ data: { slug: tag, name: tag, kind: "CAMP_SITE", status: "PUBLISHED", source: "USER", fee: "UNKNOWN" } })).id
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
})
