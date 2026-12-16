/** Entegrasyon testi: dev DB gerekir. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { ForbiddenError } from "@/lib/authz"
import { prisma } from "@/lib/db"
import { deleteAccount, exportUserData } from "@/lib/services/account"
import { submitCampsiteClaim } from "@/lib/services/campsite-claim"
import { listNotifications } from "@/lib/services/notifications"
import { approveCampsiteClaim, countPendingClaims, listCampsiteClaims, rejectCampsiteClaim, revokeCampsiteClaim } from "./campsite-claims"
import { ClaimConflictError, ClaimSelfApprovalError, ClaimStateError, ClaimUserInactiveError } from "./errors"
import { mergeCampsites } from "./merge"
import { actor, cleanup, mkCamp, mkUser } from "./test-helpers"

const userIds: string[] = []
const campIds: string[] = []
let mod: Awaited<ReturnType<typeof mkUser>>
let admin: Awaited<ReturnType<typeof mkUser>>
let member: Awaited<ReturnType<typeof mkUser>>

const input = { contactName: "Ayşe Yılmaz", role: "OWNER" as const, phone: "0532 111 22 33", note: "web sitemizde bu numara var" }
const claim = (u: { id: string; role: string }, slug: string) => submitCampsiteClaim(actor(u), slug, input)
const ownerOf = async (id: string) => (await prisma.campsite.findUniqueOrThrow({ where: { id } })).ownerId

beforeAll(async () => {
  mod = await mkUser(userIds, "kmod", { role: "MODERATOR" })
  admin = await mkUser(userIds, "kadm", { role: "ADMIN" })
  member = await mkUser(userIds, "kmem")
})
afterAll(async () => {
  await cleanup({ userIds, campIds })
  await prisma.$disconnect()
})

describe("onay", () => {
  it("yalnızca moderatör+; sahip atanır, diğer bekleyenler düşer ve bildirim alır, denetim yazılır", async () => {
    const c = await mkCamp(campIds, "k1")
    const u1 = await mkUser(userIds, "k1a")
    const u2 = await mkUser(userIds, "k1b")
    const c1 = await claim(u1, c.slug)
    const c2 = await claim(u2, c.slug)

    await expect(approveCampsiteClaim(actor(member), { id: c1.id })).rejects.toBeInstanceOf(ForbiddenError)
    await expect(countPendingClaims(actor(member))).rejects.toBeInstanceOf(ForbiddenError)
    await expect(listCampsiteClaims(actor(member))).rejects.toBeInstanceOf(ForbiddenError)

    const res = await approveCampsiteClaim(actor(mod), { id: c1.id, ip: "10.0.0.2" })
    expect(res.tags).toEqual([`campsite:${c.slug}`])
    expect(await ownerOf(c.id)).toBe(u1.id)
    expect(await prisma.campsiteClaim.findUniqueOrThrow({ where: { id: c1.id } })).toMatchObject({ status: "APPROVED", reviewedById: mod.id })
    expect(await prisma.campsiteClaim.findUniqueOrThrow({ where: { id: c2.id } })).toMatchObject({ status: "REJECTED", rejectionReason: "other_approved" })
    expect((await listNotifications(u1.id, 1)).items[0]).toMatchObject({ type: "CLAIM_APPROVED", href: `/kamp/${c.slug}` })
    expect((await listNotifications(u2.id, 1)).items[0]).toMatchObject({ type: "CLAIM_REJECTED", message: "Bu kamp için başka bir başvuru onaylandı" })
    expect(await prisma.auditLog.count({ where: { actorId: mod.id, action: "campsite.claim_approve", targetId: c.id } })).toBe(1)
    // Aynı başvuru ikinci kez onaylanamaz.
    await expect(approveCampsiteClaim(actor(mod), { id: c1.id })).rejects.toBeInstanceOf(ClaimStateError)
  })

  it("eşzamanlı iki onay: biri başarır, öteki ClaimConflictError; tek sahip kalır", async () => {
    const c = await mkCamp(campIds, "k2")
    const u1 = await mkUser(userIds, "k2a")
    const u2 = await mkUser(userIds, "k2b")
    const c1 = await claim(u1, c.slug)
    const c2 = await claim(u2, c.slug)
    const results = await Promise.allSettled([approveCampsiteClaim(actor(mod), { id: c1.id }), approveCampsiteClaim(actor(admin), { id: c2.id })])
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1)
    const lost = results.find((r): r is PromiseRejectedResult => r.status === "rejected")
    expect(lost?.reason).toBeInstanceOf(ClaimConflictError)
    expect([u1.id, u2.id]).toContain(await ownerOf(c.id))
    expect(await prisma.campsiteClaim.count({ where: { campsiteId: c.id, status: "APPROVED" } })).toBe(1)
  })

  it("aktif olmayan üyenin başvurusu onaylanamaz", async () => {
    const c = await mkCamp(campIds, "k3")
    const u = await mkUser(userIds, "k3a")
    const cl = await claim(u, c.slug)
    await prisma.user.update({ where: { id: u.id }, data: { status: "SUSPENDED" } })
    await expect(approveCampsiteClaim(actor(mod), { id: cl.id })).rejects.toBeInstanceOf(ClaimUserInactiveError)
    expect(await ownerOf(c.id)).toBeNull()
  })
})

describe("red ve kaldırma", () => {
  it("red gerekçesi üyeye gider; kamp sahipsiz kalır; geçersiz gerekçe ve ikinci işlem reddedilir", async () => {
    const c = await mkCamp(campIds, "k4")
    const u = await mkUser(userIds, "k4a")
    const cl = await claim(u, c.slug)
    await expect(rejectCampsiteClaim(actor(member), { id: cl.id, reason: "other" })).rejects.toBeInstanceOf(ForbiddenError)
    await expect(rejectCampsiteClaim(actor(mod), { id: cl.id, reason: "other_approved" as never })).rejects.toBeInstanceOf(ClaimStateError)
    await rejectCampsiteClaim(actor(mod), { id: cl.id, reason: "unverifiable" })
    expect(await ownerOf(c.id)).toBeNull()
    expect(await prisma.campsiteClaim.findUniqueOrThrow({ where: { id: cl.id } })).toMatchObject({ status: "REJECTED", rejectionReason: "unverifiable" })
    expect((await listNotifications(u.id, 1)).items[0]).toMatchObject({ type: "CLAIM_REJECTED", message: "Doğrulayamadık" })
    expect(await prisma.auditLog.count({ where: { actorId: mod.id, action: "campsite.claim_reject", targetId: c.id } })).toBe(1)
    await expect(rejectCampsiteClaim(actor(mod), { id: cl.id, reason: "other" })).rejects.toBeInstanceOf(ClaimStateError)
    await expect(approveCampsiteClaim(actor(mod), { id: cl.id })).rejects.toBeInstanceOf(ClaimStateError)
  })

  it("sahipliği yalnızca admin kaldırır; bildirim yok; kamp yeniden başvuruya açılır", async () => {
    const c = await mkCamp(campIds, "k5")
    const u = await mkUser(userIds, "k5a")
    const cl = await claim(u, c.slug)
    await approveCampsiteClaim(actor(mod), { id: cl.id })
    const before = await prisma.notification.count({ where: { userId: u.id } })
    await expect(revokeCampsiteClaim(actor(mod), { id: cl.id })).rejects.toBeInstanceOf(ForbiddenError)
    await revokeCampsiteClaim(actor(admin), { id: cl.id, ip: "10.0.0.3" })
    expect(await ownerOf(c.id)).toBeNull()
    expect((await prisma.campsiteClaim.findUniqueOrThrow({ where: { id: cl.id } })).status).toBe("REVOKED")
    expect(await prisma.notification.count({ where: { userId: u.id } })).toBe(before)
    expect(await prisma.auditLog.count({ where: { actorId: admin.id, action: "campsite.claim_revoke", targetId: c.id } })).toBe(1)
    await expect(revokeCampsiteClaim(actor(admin), { id: cl.id })).rejects.toBeInstanceOf(ClaimStateError)
    await expect(claim(u, c.slug)).resolves.toMatchObject({ replaced: false })
  })
})

describe("yönetim listesi", () => {
  it("bekleyenler kampın kayıtlı telefon/web adresiyle, onaylılar ayrı sekmede; sayı rozeti", async () => {
    const c = await mkCamp(campIds, "k6")
    await prisma.campsite.update({ where: { id: c.id }, data: { phone: "0242 000 11 22", website: "https://ornek-kamp.com/" } })
    const u = await mkUser(userIds, "k6a")
    const cl = await claim(u, c.slug)
    const pending = await listCampsiteClaims(actor(mod), "pending", 1)
    const row = pending.items.find((r) => r.id === cl.id)
    expect(row).toMatchObject({
      status: "PENDING", contactName: "Ayşe Yılmaz", role: "OWNER", phone: "0532 111 22 33", note: "web sitemizde bu numara var",
      campsite: { slug: c.slug, phone: "0242 000 11 22", website: "https://ornek-kamp.com/" },
      user: { id: u.id },
    })
    expect(pending.counts.pending).toBe(await countPendingClaims(actor(mod)))
    await approveCampsiteClaim(actor(mod), { id: cl.id })
    expect((await listCampsiteClaims(actor(mod), "pending")).items.find((r) => r.id === cl.id)).toBeUndefined()
    expect((await listCampsiteClaims(actor(admin), "approved")).items.find((r) => r.id === cl.id)).toMatchObject({ status: "APPROVED" })
    // Yayından kalkan kampın başvurusu kuyrukta görünmez.
    const h = await mkCamp(campIds, "k6h")
    const hc = await claim(await mkUser(userIds, "k6b"), h.slug)
    await prisma.campsite.update({ where: { id: h.id }, data: { status: "HIDDEN" } })
    expect((await listCampsiteClaims(actor(mod), "pending")).items.find((r) => r.id === hc.id)).toBeUndefined()
  })
})

describe("birleştirme", () => {
  it("kalanın sahibi yoksa birleşenin sahibi ve onaylı başvurusu taşınır; bekleyenler kalana geçer", async () => {
    const keep = await mkCamp(campIds, "k7a")
    const drop = await mkCamp(campIds, "k7b")
    const owner = await mkUser(userIds, "k7o")
    const waiting = await mkUser(userIds, "k7w")
    const oc = await claim(owner, drop.slug)
    await approveCampsiteClaim(actor(mod), { id: oc.id })
    const wc = await claim(waiting, keep.slug) // kalan sahipsizken bekliyor
    await mergeCampsites(actor(admin), { keepId: keep.id, dropId: drop.id })
    expect(await ownerOf(keep.id)).toBe(owner.id)
    expect(await ownerOf(drop.id)).toBeNull()
    expect(await prisma.campsiteClaim.findUniqueOrThrow({ where: { id: oc.id } })).toMatchObject({ campsiteId: keep.id, status: "APPROVED" })
    // Kalan artık sahipli: bekleyen düşer.
    expect(await prisma.campsiteClaim.findUniqueOrThrow({ where: { id: wc.id } })).toMatchObject({ status: "REJECTED", rejectionReason: "other_approved" })
    expect((await listNotifications(waiting.id, 1)).items[0]).toMatchObject({ type: "CLAIM_REJECTED" })
  })

  it("ikisinin de sahibi varsa kalanınki kalır, öteki onaylı başvuru REVOKED", async () => {
    const keep = await mkCamp(campIds, "k8a")
    const drop = await mkCamp(campIds, "k8b")
    const o1 = await mkUser(userIds, "k8o1")
    const o2 = await mkUser(userIds, "k8o2")
    const c1 = await claim(o1, keep.slug)
    const c2 = await claim(o2, drop.slug)
    await approveCampsiteClaim(actor(mod), { id: c1.id })
    await approveCampsiteClaim(actor(mod), { id: c2.id })
    await mergeCampsites(actor(admin), { keepId: keep.id, dropId: drop.id })
    expect(await ownerOf(keep.id)).toBe(o1.id)
    expect(await ownerOf(drop.id)).toBeNull()
    expect((await prisma.campsiteClaim.findUniqueOrThrow({ where: { id: c2.id } })).status).toBe("REVOKED")
    expect((await prisma.campsiteClaim.findUniqueOrThrow({ where: { id: c1.id } })).status).toBe("APPROVED")
  })

  it("sahipsiz kalan: birleşenin bekleyen başvurusu kalana taşınır (mükerrer bekleyen silinir)", async () => {
    const keep = await mkCamp(campIds, "k9a")
    const drop = await mkCamp(campIds, "k9b")
    const u = await mkUser(userIds, "k9u")
    const v = await mkUser(userIds, "k9v")
    const a = await claim(u, keep.slug)
    await claim(u, drop.slug) // aynı üye iki kampta bekliyor
    const b = await claim(v, drop.slug)
    await mergeCampsites(actor(admin), { keepId: keep.id, dropId: drop.id })
    const pend = await prisma.campsiteClaim.findMany({ where: { campsiteId: keep.id, status: "PENDING" }, select: { id: true } })
    expect(pend.map((p) => p.id).sort()).toEqual([a.id, b.id].sort())
    expect(await prisma.campsiteClaim.count({ where: { campsiteId: drop.id } })).toBe(0)
  })
})

describe("KVKK", () => {
  it("dışa aktarımda başvurular (telefon dahil) var; hesap silinince başvurular silinir, kamp sahipsiz kalır", async () => {
    const c = await mkCamp(campIds, "k10")
    const u = await mkUser(userIds, "k10u")
    const cl = await claim(u, c.slug)
    await approveCampsiteClaim(actor(mod), { id: cl.id })
    expect((await exportUserData(u.id))?.campsiteClaims).toEqual([expect.objectContaining({ phone: "0532 111 22 33", contactName: "Ayşe Yılmaz", status: "APPROVED", campsite: expect.objectContaining({ slug: c.slug }) })])
    await deleteAccount({ userId: u.id, contentMode: "anonymize" })
    expect(await prisma.campsiteClaim.count({ where: { userId: u.id } })).toBe(0)
    expect(await ownerOf(c.id)).toBeNull()
  })
})

describe("ek kurallar", () => {
  it("moderatör kendi başvurusunu onaylayamaz; admin de aynı", async () => {
    const c = await mkCamp(campIds, "x1")
    const cl = await claim(mod, c.slug)
    await expect(approveCampsiteClaim(actor(mod), { id: cl.id })).rejects.toBeInstanceOf(ClaimSelfApprovalError)
    await expect(approveCampsiteClaim(actor(admin), { id: cl.id })).resolves.toBeDefined()
    expect(await ownerOf(c.id)).toBe(mod.id)
  })
  it("e-postası doğrulanmamış üyenin başvurusu onaylanamaz", async () => {
    const c = await mkCamp(campIds, "x2")
    const u = await mkUser(userIds, "x2u")
    const cl = await claim(u, c.slug)
    await prisma.user.update({ where: { id: u.id }, data: { emailVerified: null } })
    await expect(approveCampsiteClaim(actor(mod), { id: cl.id })).rejects.toBeInstanceOf(ClaimUserInactiveError)
    expect(await ownerOf(c.id)).toBeNull()
  })
  it("onay, başka moderatörün az önce reddettiği başvuruyu ezmez ve ona bildirim göndermez", async () => {
    const c = await mkCamp(campIds, "x3")
    const u1 = await mkUser(userIds, "x3a")
    const u2 = await mkUser(userIds, "x3b")
    const c1 = await claim(u1, c.slug)
    const c2 = await claim(u2, c.slug)
    await rejectCampsiteClaim(actor(admin), { id: c2.id, reason: "not_owner" })
    await approveCampsiteClaim(actor(mod), { id: c1.id })
    expect(await prisma.campsiteClaim.findUniqueOrThrow({ where: { id: c2.id } })).toMatchObject({ status: "REJECTED", rejectionReason: "not_owner", reviewedById: admin.id })
    expect(await prisma.notification.count({ where: { userId: u2.id, type: "CLAIM_REJECTED" } })).toBe(1)
  })
  it("MODERATOR revoke yapamaz; yanlış durumdaki başvuruda approve/reject/revoke ClaimStateError", async () => {
    const c = await mkCamp(campIds, "x4")
    const u = await mkUser(userIds, "x4u")
    const cl = await claim(u, c.slug)
    // PENDING iken revoke: durum uygun değil.
    await expect(revokeCampsiteClaim(actor(admin), { id: cl.id })).rejects.toBeInstanceOf(ClaimStateError)
    await expect(revokeCampsiteClaim(actor(mod), { id: cl.id })).rejects.toBeInstanceOf(ForbiddenError)
    await approveCampsiteClaim(actor(mod), { id: cl.id })
    // APPROVED iken approve/reject uygun değil.
    await expect(approveCampsiteClaim(actor(mod), { id: cl.id })).rejects.toBeInstanceOf(ClaimStateError)
    await expect(rejectCampsiteClaim(actor(mod), { id: cl.id, reason: "other" })).rejects.toBeInstanceOf(ClaimStateError)
    await expect(revokeCampsiteClaim(actor(mod), { id: cl.id })).rejects.toBeInstanceOf(ForbiddenError)
    expect(await ownerOf(c.id)).toBe(u.id)
    await expect(approveCampsiteClaim(actor(mod), { id: "yok0000000000" })).rejects.toBeInstanceOf(ClaimStateError)
    await expect(rejectCampsiteClaim(actor(mod), { id: "yok0000000000", reason: "other" })).rejects.toBeInstanceOf(ClaimStateError)
  })
})
