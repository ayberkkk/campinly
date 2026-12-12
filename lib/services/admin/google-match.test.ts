/** Entegrasyon testi: dev DB gerekir. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
import { ForbiddenError } from "@/lib/authz"
import { prisma } from "@/lib/db"
import { CampsiteUnavailableError } from "./errors"
import { GooglePlaceAlreadyLinkedError, setGooglePlaceId } from "./google-match"
import { InvalidInputError } from "./shared"
import { actor, cleanup, mkCamp, mkUser, run } from "./test-helpers"

const userIds: string[] = []
const campIds: string[] = []
let admin: Awaited<ReturnType<typeof mkUser>>
let mod: Awaited<ReturnType<typeof mkUser>>
const pid = (k: string) => `ChIJgm${run}${k}`.padEnd(14, "x")

beforeAll(async () => {
  admin = await mkUser(userIds, "gadm", { role: "ADMIN" })
  mod = await mkUser(userIds, "gmod", { role: "MODERATOR" })
})
afterAll(async () => {
  await prisma.auditLog.deleteMany({ where: { targetId: { in: campIds } } })
  await cleanup({ userIds, campIds })
  await prisma.$disconnect()
})

const audits = (id: string) => prisma.auditLog.findMany({ where: { targetId: id }, orderBy: { createdAt: "asc" } })

describe("setGooglePlaceId", () => {
  it("eşleştirir/kaldırır ve AuditLog yazar", async () => {
    const c = await mkCamp(campIds, "g1")
    await setGooglePlaceId(actor(admin), { id: c.id, placeId: pid("a") })
    let row = await prisma.campsite.findUniqueOrThrow({ where: { id: c.id } })
    expect(row.googlePlaceId).toBe(pid("a"))
    expect(row.googlePlaceIdCheckedAt).not.toBeNull()
    await setGooglePlaceId(actor(admin), { id: c.id, placeId: null })
    row = await prisma.campsite.findUniqueOrThrow({ where: { id: c.id } })
    expect(row.googlePlaceId).toBeNull()
    expect(row.googlePlaceIdCheckedAt).toBeNull()
    const a = await audits(c.id)
    expect(a.map((x) => x.action)).toEqual(["campsite.google_match", "campsite.google_unmatch"])
    expect(a[0]).toMatchObject({ actorId: admin.id, targetType: "CAMPSITE", metadata: { placeId: pid("a") } })
    expect(a[1]).toMatchObject({ metadata: { placeId: pid("a") } })
  })

  it("başka kampa bağlı yer kimliği reddedilir; yazım/audit olmaz", async () => {
    const c1 = await mkCamp(campIds, "g2")
    const c2 = await mkCamp(campIds, "g3")
    await setGooglePlaceId(actor(admin), { id: c1.id, placeId: pid("b") })
    await expect(setGooglePlaceId(actor(admin), { id: c2.id, placeId: pid("b") })).rejects.toBeInstanceOf(GooglePlaceAlreadyLinkedError)
    expect((await prisma.campsite.findUniqueOrThrow({ where: { id: c2.id } })).googlePlaceId).toBeNull()
    expect(await audits(c2.id)).toHaveLength(0)
    // aynı kampa tekrar bağlamak serbest
    await setGooglePlaceId(actor(admin), { id: c1.id, placeId: pid("b") })
  })

  it("moderatör reddedilir; geçersiz kimlik reddedilir", async () => {
    const c = await mkCamp(campIds, "g4")
    await expect(setGooglePlaceId(actor(mod), { id: c.id, placeId: pid("c") })).rejects.toBeInstanceOf(ForbiddenError)
    await expect(setGooglePlaceId(actor(admin), { id: c.id, placeId: "../x" })).rejects.toBeInstanceOf(InvalidInputError)
    expect((await prisma.campsite.findUniqueOrThrow({ where: { id: c.id } })).googlePlaceId).toBeNull()
    expect(await audits(c.id)).toHaveLength(0)
  })

  it("MERGED kamp reddedilir", async () => {
    const c = await mkCamp(campIds, "g5")
    await prisma.campsite.update({ where: { id: c.id }, data: { status: "MERGED" } })
    await expect(setGooglePlaceId(actor(admin), { id: c.id, placeId: pid("d") })).rejects.toBeInstanceOf(CampsiteUnavailableError)
    await expect(setGooglePlaceId(actor(admin), { id: "yok-" + run, placeId: null })).rejects.toBeInstanceOf(CampsiteUnavailableError)
    expect((await prisma.campsite.findUniqueOrThrow({ where: { id: c.id } })).googlePlaceId).toBeNull()
  })
})
