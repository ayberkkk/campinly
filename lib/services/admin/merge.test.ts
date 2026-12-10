/** Entegrasyon testi: dev DB gerekir. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { ForbiddenError } from "@/lib/authz"
import { resolveSlugGate } from "@/lib/campsite-gate"
import { prisma } from "@/lib/db"
import { nearbyCampsites, setCampsiteLocation } from "@/lib/geo/campsites"
import { diffMapped } from "@/lib/osm/diff"
import { MergeError } from "./errors"
import { dismissDuplicate, listDuplicateCandidates } from "./duplicates"
import { getMergePreview, mergeCampsites } from "./merge"
import { actor, cleanup, mkCamp, mkReview, mkUser, run } from "./test-helpers"

const userIds: string[] = []
const campIds: string[] = []
let admin: Awaited<ReturnType<typeof mkUser>>
let mod: Awaited<ReturnType<typeof mkUser>>
let u1: Awaited<ReturnType<typeof mkUser>>
let u2: Awaited<ReturnType<typeof mkUser>>

beforeAll(async () => {
  admin = await mkUser(userIds, "adm", { role: "ADMIN" })
  mod = await mkUser(userIds, "mod", { role: "MODERATOR" })
  u1 = await mkUser(userIds, "u1")
  u2 = await mkUser(userIds, "u2")
})

afterAll(async () => {
  await prisma.campsiteRedirect.deleteMany({ where: { campsiteId: { in: campIds } } })
  await prisma.duplicateDismissal.deleteMany({ where: { OR: [{ aId: { in: campIds } }, { bId: { in: campIds } }] } })
  await prisma.review.deleteMany({ where: { campsiteId: { in: campIds } } })
  await prisma.favorite.deleteMany({ where: { campsiteId: { in: campIds } } })
  await prisma.campsiteStay.deleteMany({ where: { campsiteId: { in: campIds } } })
  await cleanup({ userIds, campIds })
  await prisma.$disconnect()
})

describe("birleştirme", () => {
  it("moderatör birleştiremez; kendisiyle birleştirme ve MERGED reddedilir", async () => {
    const a = await mkCamp(campIds, "ma")
    const b = await mkCamp(campIds, "mb")
    await expect(mergeCampsites(actor(mod), { keepId: a.id, dropId: b.id })).rejects.toBeInstanceOf(ForbiddenError)
    await expect(getMergePreview(actor(mod), a.id, b.id)).rejects.toBeInstanceOf(ForbiddenError)
    await expect(mergeCampsites(actor(admin), { keepId: a.id, dropId: a.id })).rejects.toBeInstanceOf(MergeError)
    await prisma.campsite.update({ where: { id: b.id }, data: { status: "MERGED" } })
    await expect(mergeCampsites(actor(admin), { keepId: a.id, dropId: b.id })).rejects.toMatchObject({ code: "merged" })
  })

  it("yorum çakışması (daha yeni kalır), taşıma, sayaçlar, yönlendirme, boş alan doldurma", async () => {
    const keep = await mkCamp(campIds, "k")
    const drop = await mkCamp(campIds, "d")
    await setCampsiteLocation(keep.id, { lat: 38.9, lng: 34.1 })
    await setCampsiteLocation(drop.id, { lat: 38.9001, lng: 34.1001 })
    await prisma.campsite.update({ where: { id: drop.id }, data: { website: "https://ornek.com", phone: "+90 555 000 00 00", hasWater: true } })
    await prisma.campsite.update({ where: { id: keep.id }, data: { phone: "KALAN", lockedFields: ["hasWater"] } })
    // u1: iki kampta da yorum (drop'taki daha yeni). u2: yalnızca drop'ta.
    const rk = await mkReview(keep.id, u1.id, 2, "Eski yorum burada yazıldı, pek beğenmedim.")
    const rd = await mkReview(drop.id, u1.id, 5, "Yeni yorum burada yazıldı, harikaydı bence.")
    await prisma.review.update({ where: { id: rk.id }, data: { createdAt: new Date("2026-01-01") } })
    await prisma.review.update({ where: { id: rd.id }, data: { createdAt: new Date("2026-06-01") } })
    await mkReview(drop.id, u2.id, 4)
    await prisma.favorite.create({ data: { userId: u2.id, campsiteId: drop.id, list: "FAVORITE" } })
    await prisma.campsiteStay.create({ data: { userId: u1.id, campsiteId: drop.id } })
    await prisma.campsiteStay.create({ data: { userId: u1.id, campsiteId: keep.id } })
    await prisma.photo.create({ data: { source: "ADMIN", campsiteId: drop.id, storageKey: "test/m.webp", width: 1, height: 1, variants: {}, status: "PUBLISHED" } })

    const preview = await getMergePreview(actor(admin), keep.id, drop.id)
    expect(preview!.blocked).toBeNull()
    expect(preview!.distanceM).toBeLessThan(30)

    const res = await mergeCampsites(actor(admin), { keepId: keep.id, dropId: drop.id })
    expect(res.moved.reviewConflicts).toBe(1)
    expect(res.moved.reviews).toBe(1)
    expect(res.filled.sort()).toEqual(["website"]) // phone dolu, hasWater kilitli
    expect(res.tags).toContain(`campsite:${drop.slug}`)

    const k = await prisma.campsite.findUnique({ where: { id: keep.id } })
    const d = await prisma.campsite.findUnique({ where: { id: drop.id } })
    expect(k).toMatchObject({ reviewCount: 2, photoCount: 1, stayCount: 1, website: "https://ornek.com", phone: "KALAN", hasWater: null })
    expect(d).toMatchObject({ status: "MERGED", mergedIntoId: keep.id, reviewCount: 0, photoCount: 0 })
    const winner = await prisma.review.findUnique({ where: { id: rk.id }, include: { revisions: true } })
    expect(winner).toMatchObject({ overall: 5, status: "PUBLISHED" })
    expect(winner!.revisions).toHaveLength(1)
    expect(winner!.revisions[0].overall).toBe(2)
    expect((await prisma.review.findUnique({ where: { id: rd.id } }))!.status).toBe("DELETED")
    expect(await prisma.favorite.count({ where: { campsiteId: keep.id, userId: u2.id } })).toBe(1)
    expect(await prisma.photo.count({ where: { campsiteId: keep.id } })).toBe(1)

    // 301: eski slug yeni kampa yönlenir; birleşen kamp herkese açık yüzeyde yok.
    expect(await prisma.campsiteRedirect.findUnique({ where: { oldSlug: drop.slug } })).toMatchObject({ campsiteId: keep.id })
    expect(await resolveSlugGate(drop.slug)).toEqual({ type: "redirect", slug: keep.slug })
    expect((await nearbyCampsites(38.9, 34.1, 1)).map((x) => x.id)).toEqual([keep.id])
    expect(await prisma.auditLog.count({ where: { actorId: admin.id, action: "campsite.merge", targetId: keep.id } })).toBe(1)

    // İkinci kez birleştirme reddedilir.
    await expect(mergeCampsites(actor(admin), { keepId: keep.id, dropId: drop.id })).rejects.toMatchObject({ code: "merged" })
  })

  it("zincir: önceki yönlendirmeler yeni kampa taşınır", async () => {
    const a = await mkCamp(campIds, "ca")
    const b = await mkCamp(campIds, "cb")
    const c = await mkCamp(campIds, "cc")
    await mergeCampsites(actor(admin), { keepId: b.id, dropId: a.id })
    await mergeCampsites(actor(admin), { keepId: c.id, dropId: b.id })
    const reds = await prisma.campsiteRedirect.findMany({ where: { oldSlug: { in: [a.slug, b.slug] } } })
    expect(reds.map((r) => r.campsiteId)).toEqual([c.id, c.id])
    expect((await prisma.campsite.findUnique({ where: { id: a.id } }))!.mergedIntoId).toBe(c.id)
  })
})

describe("birleştirme: kurallar ve yan etkiler", () => {
  it("doldurulan alanlar kilitlenir (OSM farkı geri almaz); devralınan kapak kilitlenir", async () => {
    const keep = await mkCamp(campIds, "lk")
    const drop = await mkCamp(campIds, "ld")
    const photo = await prisma.photo.create({ data: { source: "ADMIN", campsiteId: drop.id, storageKey: "test/lk.webp", width: 1, height: 1, variants: {}, status: "PUBLISHED" } })
    await prisma.campsite.update({ where: { id: drop.id }, data: { website: "https://ornek.com/", coverPhotoId: photo.id } })
    await mergeCampsites(actor(admin), { keepId: keep.id, dropId: drop.id })
    const k = await prisma.campsite.findUnique({ where: { id: keep.id } })
    expect(k!.lockedFields).toEqual(expect.arrayContaining(["website", "coverPhotoId"]))
    expect(k!.coverPhotoId).toBe(photo.id)
    expect(Object.keys(diffMapped({ website: "https://ornek.com/" } as never, { website: null } as never, k!.lockedFields))).not.toContain("website")
  })

  it("kalan yayında değilse ya da birleşen PENDING/REJECTED ise reddedilir; önizleme aynı kuralı söyler", async () => {
    const pub = await mkCamp(campIds, "sp")
    const hid = await mkCamp(campIds, "sh")
    await prisma.campsite.update({ where: { id: hid.id }, data: { status: "HIDDEN" } })
    expect((await getMergePreview(actor(admin), hid.id, pub.id))!.blocked).toBe("status")
    await expect(mergeCampsites(actor(admin), { keepId: hid.id, dropId: pub.id })).rejects.toMatchObject({ code: "status" })
    for (const st of ["PENDING", "REJECTED"] as const) {
      const x = await mkCamp(campIds, `x${st.toLowerCase()}`)
      await prisma.campsite.update({ where: { id: x.id }, data: { status: st } })
      expect((await getMergePreview(actor(admin), pub.id, x.id))!.blocked).toBe("status")
      await expect(mergeCampsites(actor(admin), { keepId: pub.id, dropId: x.id })).rejects.toMatchObject({ code: "status" })
    }
    expect((await getMergePreview(actor(admin), pub.id, hid.id))!.blocked).toBeNull() // gizli birleşen serbest
  })

  it("kaybeden yorumun yanıt bildirimi kazanana işaret eder; kazanan HIDDEN ise gizli kalır", async () => {
    const keep = await mkCamp(campIds, "nk")
    const drop = await mkCamp(campIds, "nd")
    const rk = await mkReview(keep.id, u1.id, 2, "Eski ve gizlenmiş yorum burada yazılmıştı bir zamanlar.")
    const rd = await mkReview(drop.id, u1.id, 5, "Yeni yorum burada yazıldı, harikaydı bence gerçekten.")
    await prisma.review.update({ where: { id: rk.id }, data: { createdAt: new Date("2026-01-01"), status: "HIDDEN" } })
    await prisma.review.update({ where: { id: rd.id }, data: { createdAt: new Date("2026-06-01") } })
    const note = await prisma.notification.create({ data: { userId: u1.id, type: "REVIEW_REPLY", payload: { reviewId: rd.id, replyId: "x", fromUserId: u2.id } } })
    await mergeCampsites(actor(admin), { keepId: keep.id, dropId: drop.id })
    const n = await prisma.notification.findUnique({ where: { id: note.id } })
    expect((n!.payload as { reviewId: string }).reviewId).toBe(rk.id)
    expect(await prisma.review.findUnique({ where: { id: rk.id } })).toMatchObject({ overall: 5, status: "HIDDEN" })
  })
})

describe("mükerrer adaylar", () => {
  it("aday listelenir; 'farklı yerler' sonrası bir daha listelenmez", async () => {
    const a = await prisma.campsite.create({ data: { slug: `dup-${run}-a`, name: `Zeytinlik Plaj Kampi ${run}`, kind: "CAMP_SITE", status: "PUBLISHED", source: "USER", fee: "UNKNOWN" } })
    const b = await prisma.campsite.create({ data: { slug: `dup-${run}-b`, name: `Zeytinlik Plaj Kampı ${run}`, kind: "CAMP_SITE", status: "PUBLISHED", source: "USER", fee: "UNKNOWN" } })
    campIds.push(a.id, b.id)
    await setCampsiteLocation(a.id, { lat: 37.1, lng: 29.1 })
    await setCampsiteLocation(b.id, { lat: 37.1001, lng: 29.1001 })
    const find = async () => {
      for (let p = 1; ; p++) {
        const page = await listDuplicateCandidates(actor(admin), p)
        const hit = page.items.find((i) => [i.aId, i.bId].sort().join() === [a.id, b.id].sort().join())
        if (hit || p >= page.pageCount) return hit
      }
    }
    expect(await find()).toBeDefined()
    await expect(listDuplicateCandidates(actor(mod))).rejects.toBeInstanceOf(ForbiddenError)
    await dismissDuplicate(actor(admin), { aId: b.id, bId: a.id })
    expect(await find()).toBeUndefined()
    await dismissDuplicate(actor(admin), { aId: a.id, bId: b.id }) // idempotent
  })
})
