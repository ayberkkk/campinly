/** Entegrasyon testi: dev DB gerekir. */
import { readFileSync } from "node:fs"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { ForbiddenError } from "@/lib/authz"
import { clearSlugGateCache, resolveSlugGate } from "@/lib/campsite-gate"
import { prisma } from "@/lib/db"
import { campsitesInBbox, nearbyCampsites, setCampsiteLocation } from "@/lib/geo/campsites"
import { diffMapped } from "@/lib/osm/diff"
import { bulkHideMissing, getCampsiteDetail, listCampsites, setCampsiteCover, setCampsiteStatus, unlockCampsiteField, updateCampsite } from "./campsites"
import { CampsiteUnavailableError, OutsideTurkeyError } from "./errors"
import { actor, cleanup, mkCamp, mkUser } from "./test-helpers"

const userIds: string[] = []
const campIds: string[] = []
let mod: Awaited<ReturnType<typeof mkUser>>
let member: Awaited<ReturnType<typeof mkUser>>
let camp: Awaited<ReturnType<typeof mkCamp>>
const LAT = 39.123
const LNG = 33.456

beforeAll(async () => {
  mod = await mkUser(userIds, "mod", { role: "MODERATOR" })
  member = await mkUser(userIds, "mem")
  camp = await mkCamp(campIds, "ed")
  await setCampsiteLocation(camp.id, { lat: LAT, lng: LNG })
})

afterAll(async () => {
  await cleanup({ userIds, campIds })
  await prisma.$disconnect()
})

describe("kamp düzenleme ve kilit", () => {
  it("üye listeleyemez / düzenleyemez", async () => {
    await expect(listCampsites(actor(member))).rejects.toBeInstanceOf(ForbiddenError)
    await expect(updateCampsite(actor(member), { id: camp.id, name: "Hack" })).rejects.toBeInstanceOf(ForbiddenError)
  })

  it("değişen alanlar kilitlenir, slug değişmez, OSM farkı kilitli alanı ezmez, kilit açılır", async () => {
    const res = await updateCampsite(actor(mod), { id: camp.id, name: "Yeni Ad", hasWater: true, fee: "FREE" })
    expect(res.changed.sort()).toEqual(["fee", "hasWater", "name"])
    const row = await prisma.campsite.findUnique({ where: { id: camp.id } })
    expect(row).toMatchObject({ name: "Yeni Ad", slug: camp.slug, hasWater: true })
    expect(row!.lockedFields.sort()).toEqual(["fee", "hasWater", "name"])
    // Aynı değer tekrar gönderilirse değişiklik/kilit yok.
    expect((await updateCampsite(actor(mod), { id: camp.id, name: "Yeni Ad" })).changed).toEqual([])
    // İçe aktarma farkı kilitli alanı atlar.
    const mapped = { name: "OSM Adı", hasWater: false, hasShower: true } as never
    const diff = diffMapped({ name: "Yeni Ad", hasWater: true, hasShower: null } as never, mapped, row!.lockedFields)
    expect(Object.keys(diff)).toEqual(["hasShower"])
    await unlockCampsiteField(actor(mod), { id: camp.id, field: "name" })
    const after = await prisma.campsite.findUnique({ where: { id: camp.id } })
    expect(after!.lockedFields).not.toContain("name")
    expect(Object.keys(diffMapped({ name: "Yeni Ad" } as never, { name: "OSM Adı" } as never, after!.lockedFields))).toContain("name")
    const audit = await prisma.auditLog.findFirst({ where: { actorId: mod.id, action: "campsite.edit", targetId: camp.id } })
    expect(audit).not.toBeNull()
  })

  it("formu değiştirmeden göndermek değişiklik sayılmaz (satır sonu, boşluk, URL biçimi)", async () => {
    const c = await mkCamp(campIds, "nm")
    await prisma.campsite.update({ where: { id: c.id }, data: { description: "Satır bir\nSatır iki", website: "https://ornek.com/yol", feeNote: null } })
    const res = await updateCampsite(actor(mod), { id: c.id, name: `${c.name}  `, description: "  Satır bir\r\nSatır iki ", website: "https://ornek.com/yol", feeNote: null })
    expect(res.changed).toEqual([])
    expect((await prisma.campsite.findUnique({ where: { id: c.id } }))!.lockedFields).toEqual([])
    expect((await updateCampsite(actor(mod), { id: c.id, description: "Başka" })).changed).toEqual(["description"])
  })

  it("Türkiye dışı konuma taşımak reddedilir (il bulunamaz)", async () => {
    await expect(updateCampsite(actor(mod), { id: camp.id, lat: 35.8, lng: 26 })).rejects.toBeInstanceOf(OutsideTurkeyError)
  })

  it("konum değişince il/ilçe yeniden atanır ve konum kilitlenir; geçersiz koordinat reddedilir", async () => {
    await updateCampsite(actor(mod), { id: camp.id, lat: 39.2, lng: 33.5 })
    const d = await getCampsiteDetail(actor(mod), camp.id)
    expect(d!.lat).toBeCloseTo(39.2, 4)
    expect(d!.lockedFields).toContain("location")
    await expect(updateCampsite(actor(mod), { id: camp.id, lat: 95, lng: 33 })).rejects.toThrow()
  })

  it("gizlenen kamp herkese açık yüzeylerden kaybolur, yayınlanınca döner", async () => {
    const c = await mkCamp(campIds, "hid")
    await setCampsiteLocation(c.id, { lat: 40.5, lng: 35.5 })
    const bbox = { west: 35.49, south: 40.49, east: 35.51, north: 40.51 }
    expect((await campsitesInBbox(bbox)).map((x) => x.id)).toContain(c.id)
    expect((await setCampsiteStatus(actor(mod), { id: c.id, status: "HIDDEN" })).changed).toBe(true)
    expect((await campsitesInBbox(bbox)).map((x) => x.id)).not.toContain(c.id)
    expect((await nearbyCampsites(40.5, 35.5, 1)).map((x) => x.id)).not.toContain(c.id)
    expect(await resolveSlugGate(c.slug)).toEqual({ type: "notFound" })
    // Yinelenen gizleme etkisiz; yayınla geri açar.
    expect((await setCampsiteStatus(actor(mod), { id: c.id, status: "HIDDEN" })).changed).toBe(false)
    expect((await setCampsiteStatus(actor(mod), { id: c.id, status: "PUBLISHED" })).changed).toBe(true)
    clearSlugGateCache()
    expect((await campsitesInBbox(bbox)).map((x) => x.id)).toContain(c.id)
  })

  it("birleştirilmiş kamp düzenlenemez / yayınlanamaz", async () => {
    const m = await prisma.campsite.create({ data: { slug: `adm-merged-${camp.slug}`, name: "M", kind: "CAMP_SITE", status: "MERGED", source: "USER", fee: "UNKNOWN", mergedIntoId: camp.id } })
    campIds.push(m.id)
    await expect(updateCampsite(actor(mod), { id: m.id, name: "Yeni" })).rejects.toBeInstanceOf(CampsiteUnavailableError)
    expect((await setCampsiteStatus(actor(mod), { id: m.id, status: "PUBLISHED" })).changed).toBe(false)
    expect((await prisma.campsite.findUnique({ where: { id: m.id } }))!.status).toBe("MERGED")
  })

  it("kapak: yalnızca kampın kendi yayındaki fotoğrafı; elle seçim kilitler, otomatik açar", async () => {
    const mine = await prisma.photo.create({ data: { source: "ADMIN", campsiteId: camp.id, storageKey: "test/x.webp", width: 10, height: 10, variants: {}, status: "PUBLISHED" } })
    const other = await mkCamp(campIds, "oc")
    const foreign = await prisma.photo.create({ data: { source: "ADMIN", campsiteId: other.id, storageKey: "test/y.webp", width: 10, height: 10, variants: {}, status: "PUBLISHED" } })
    await expect(setCampsiteCover(actor(mod), { id: camp.id, photoId: foreign.id })).rejects.toThrow()
    await setCampsiteCover(actor(mod), { id: camp.id, photoId: mine.id })
    let row = await prisma.campsite.findUnique({ where: { id: camp.id } })
    expect(row!.coverPhotoId).toBe(mine.id)
    expect(row!.lockedFields).toContain("coverPhotoId")
    await setCampsiteCover(actor(mod), { id: camp.id, photoId: null })
    row = await prisma.campsite.findUnique({ where: { id: camp.id } })
    expect(row!.coverPhotoId).toBeNull()
    expect(row!.lockedFields).not.toContain("coverPhotoId")
  })

  it("toplu gizleme yalnızca OSM'de kayıp ve yayındakileri gizler", async () => {
    const miss = await mkCamp(campIds, "ms")
    await prisma.campsite.update({ where: { id: miss.id }, data: { osmMissingSince: new Date() } })
    const ok = await mkCamp(campIds, "ok")
    const r = await bulkHideMissing(actor(mod), [miss.id, ok.id])
    expect(r.done).toEqual([miss.id])
    expect(r.skipped).toEqual([ok.id])
    expect((await prisma.campsite.findUnique({ where: { id: ok.id } }))!.status).toBe("PUBLISHED")
  })

  it("liste: durum ve metin süzgeci", async () => {
    const p = await listCampsites(actor(mod), { q: camp.slug, status: "PUBLISHED" })
    expect(p.items.map((i) => i.id)).toContain(camp.id)
    const h = await listCampsites(actor(mod), { q: camp.slug, status: "HIDDEN" })
    expect(h.items.map((i) => i.id)).not.toContain(camp.id)
  })
})

describe("içe aktarma durumu yeniden yayınlamaz", () => {
  it("import betikleri durumu yalnızca YENİ kayıtta yazar; MERGED atlanır", () => {
    const osm = readFileSync("scripts/import-osm.ts", "utf8")
    expect(osm.match(/status: "PUBLISHED"/g)).toHaveLength(1)
    expect(osm).toContain('ex.status === "MERGED"')
    const off = readFileSync("scripts/import-official.ts", "utf8")
    const lines = off.split("\n").filter((l) => /status: "PUBLISHED"/.test(l))
    expect(lines.filter((l) => l.includes('officialRef: s.ref'))).toHaveLength(1)
    expect(off).toContain('ex.status === "MERGED"')
  })
})
