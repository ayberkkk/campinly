/** Entegrasyon testi: dev DB gerekir. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/db"
import { setCampsiteLocation } from "@/lib/geo"
import { actor, cleanup, mkCamp, mkUser } from "@/lib/services/admin/test-helpers"
import { campsiteEditProposalSchema } from "@/lib/validation/campsite-edit"
import { claimSchema } from "@/lib/validation/campsite-claim"
import { approveCampsiteClaim } from "./admin/campsite-claims"
import {
  ClaimAlreadyOwnedError,
  ClaimForbiddenError,
  ClaimLinkError,
  ClaimNotFoundError,
  ClaimPendingLimitError,
  getClaimContext,
  listMyClaims,
  submitCampsiteClaim,
} from "./campsite-claim"
import { CampsiteOwnerLostError, submitCampsiteEdit } from "./campsite-edit"
import { isCampsiteOwner } from "./campsite-claim"
import { loadCampsiteBySlug } from "./campsites"

const userIds: string[] = []
const campIds: string[] = []
let mod: Awaited<ReturnType<typeof mkUser>>
let a: Awaited<ReturnType<typeof mkUser>>
let b: Awaited<ReturnType<typeof mkUser>>

const input = { contactName: "Ayşe Yılmaz", role: "OWNER" as const, phone: "0532 111 22 33", note: null }
const edit = (over: Record<string, string> = {}) =>
  campsiteEditProposalSchema.parse({
    hasWater: "", hasElectricity: "", hasShower: "", hasToilet: "", petsAllowed: "", tentsAllowed: "", caravansAllowed: "",
    fee: "UNKNOWN", feeNote: "", name: "", phone: "", website: "", openingHours: "", note: "", ...over,
  })

beforeAll(async () => {
  mod = await mkUser(userIds, "cmod", { role: "MODERATOR" })
  a = await mkUser(userIds, "cla")
  b = await mkUser(userIds, "clb")
})
afterAll(async () => {
  await cleanup({ userIds, campIds })
  await prisma.$disconnect()
})

describe("doğrulama şeması", () => {
  const ok = { contactName: "Ayşe Yılmaz", role: "MANAGER", phone: "+90 (532) 111-22-33", note: "", consent: "on" }
  it("geçerli form kabul edilir; boş not null olur", () => {
    expect(claimSchema.parse(ok)).toMatchObject({ role: "MANAGER", note: null })
  })
  it("kısa/harfli telefon, bilinmeyen rol, onaysız ve uzun alanlar reddedilir", () => {
    expect(claimSchema.safeParse({ ...ok, phone: "12345" }).success).toBe(false)
    expect(claimSchema.safeParse({ ...ok, phone: "0532 abc 22 33 44" }).success).toBe(false)
    expect(claimSchema.safeParse({ ...ok, phone: "0".repeat(31) }).success).toBe(false)
    expect(claimSchema.safeParse({ ...ok, role: "BOSS" }).success).toBe(false)
    expect(claimSchema.safeParse({ ...ok, consent: "" }).success).toBe(false)
    expect(claimSchema.safeParse({ ...ok, contactName: "x".repeat(81) }).success).toBe(false)
    expect(claimSchema.safeParse({ ...ok, note: "x".repeat(501) }).success).toBe(false)
  })
})

describe("başvuru kuralları", () => {
  it("yetkisiz, yayında olmayan kamp ve bağlantılı not reddedilir", async () => {
    const c = await mkCamp(campIds, "cl1")
    await expect(submitCampsiteClaim({ ...actor(a), emailVerified: false }, c.slug, input)).rejects.toBeInstanceOf(ClaimForbiddenError)
    await expect(submitCampsiteClaim(actor(a), c.slug, { ...input, note: "bak https://kotu.shop" })).rejects.toBeInstanceOf(ClaimLinkError)
    await prisma.campsite.update({ where: { id: c.id }, data: { status: "HIDDEN" } })
    await expect(submitCampsiteClaim(actor(a), c.slug, input)).rejects.toBeInstanceOf(ClaimNotFoundError)
    await expect(submitCampsiteClaim(actor(a), "yok-boyle-bir-kamp", input)).rejects.toBeInstanceOf(ClaimNotFoundError)
  })

  it("aynı kamp için tek bekleyen: yenisi eskisinin yerine geçer; bağlam yalnızca kendi başvurusunu gösterir", async () => {
    const c = await mkCamp(campIds, "cl2")
    const first = await submitCampsiteClaim(actor(a), c.slug, input)
    expect(first.replaced).toBe(false)
    const second = await submitCampsiteClaim(actor(a), c.slug, { ...input, phone: "0533 999 88 77", role: "MANAGER" })
    expect(second.replaced).toBe(true)
    expect(await prisma.campsiteClaim.count({ where: { campsiteId: c.id, userId: a.id } })).toBe(1)
    await submitCampsiteClaim(actor(b), c.slug, input)

    const mine = await getClaimContext(c.slug, a.id)
    expect(mine).toMatchObject({ hasOwner: false, ownedByViewer: false, pendingClaim: { id: second.id, role: "MANAGER", phone: "0533 999 88 77" } })
    expect((await getClaimContext(c.slug, (await mkUser(userIds, "clz")).id))?.pendingClaim).toBeNull()
    expect((await getClaimContext(c.slug))?.pendingClaim).toBeNull()
    expect(await getClaimContext("yok-boyle-bir-kamp", a.id)).toBeNull()
  })

  it("toplam bekleyen başvuru en çok 3", async () => {
    const u = await mkUser(userIds, "cllim")
    const camps = await Promise.all([1, 2, 3, 4].map((i) => mkCamp(campIds, `cll${i}`)))
    for (const c of camps.slice(0, 3)) await submitCampsiteClaim(actor(u), c.slug, input)
    await expect(submitCampsiteClaim(actor(u), camps[3].slug, input)).rejects.toBeInstanceOf(ClaimPendingLimitError)
    // Var olan kampa yeniden başvurmak (yer değiştirme) sınırı aşmaz.
    await expect(submitCampsiteClaim(actor(u), camps[0].slug, input)).resolves.toMatchObject({ replaced: true })
    expect(await prisma.campsiteClaim.count({ where: { userId: u.id, status: "PENDING" } })).toBe(3)
  })

  it("sahipli kampa başvuru reddedilir (başkasının ve kendi); kendi bağlamı ownedByViewer", async () => {
    const c = await mkCamp(campIds, "cl3")
    const cl = await submitCampsiteClaim(actor(a), c.slug, input)
    await approveCampsiteClaim(actor(mod), { id: cl.id })
    expect((await prisma.campsite.findUniqueOrThrow({ where: { id: c.id } })).ownerId).toBe(a.id)
    await expect(submitCampsiteClaim(actor(b), c.slug, input)).rejects.toMatchObject({ byViewer: false })
    await expect(submitCampsiteClaim(actor(a), c.slug, input)).rejects.toMatchObject({ byViewer: true })
    await expect(submitCampsiteClaim(actor(b), c.slug, input)).rejects.toBeInstanceOf(ClaimAlreadyOwnedError)
    expect(await getClaimContext(c.slug, a.id)).toMatchObject({ hasOwner: true, ownedByViewer: true })
    expect(await getClaimContext(c.slug, b.id)).toMatchObject({ hasOwner: true, ownedByViewer: false })
    const mine = await listMyClaims(a.id)
    expect(mine.owned.map((o) => o.slug)).toContain(c.slug)
  })

  it("listMyClaims: bekleyen ve reddedilen başvurular, gerekçe etiketiyle", async () => {
    const u = await mkUser(userIds, "cllist")
    const c = await mkCamp(campIds, "cl4")
    const cl = await submitCampsiteClaim(actor(u), c.slug, input)
    expect((await listMyClaims(u.id)).claims).toEqual([expect.objectContaining({ id: cl.id, status: "PENDING", reasonLabel: null })])
    await prisma.campsiteClaim.update({ where: { id: cl.id }, data: { status: "REJECTED", rejectionReason: "unverifiable" } })
    expect((await listMyClaims(u.id)).claims).toEqual([expect.objectContaining({ status: "REJECTED", reasonLabel: "Doğrulayamadık" })])
    expect((await listMyClaims(b.id)).claims.find((x) => x.id === cl.id)).toBeUndefined()
  })
})

describe("sahibin bilgi güncellemesi", () => {
  it("sahip: bilgi anında uygulanır, alan kilitlenir, denetim yazılır, kuyruğa kayıt düşmez", async () => {
    const owner = await mkUser(userIds, "clow")
    const c = await mkCamp(campIds, "cl5")
    await prisma.campsite.update({ where: { id: c.id }, data: { ownerId: owner.id } })
    const res = await submitCampsiteEdit(actor(owner), c.slug, edit({ hasWater: "true", fee: "PAID", name: "Yeni Ad Kamp" }), { ip: "10.0.0.1" })
    expect(res).toMatchObject({ applied: true, id: "", fields: expect.arrayContaining(["hasWater", "fee", "name"]) })
    expect(res.tags).toContain(`campsite:${c.slug}`)
    const after = await prisma.campsite.findUniqueOrThrow({ where: { id: c.id } })
    expect(after).toMatchObject({ hasWater: true, fee: "PAID", name: "Yeni Ad Kamp", slug: c.slug })
    expect(after.lockedFields.sort()).toEqual(["fee", "hasWater", "name"])
    expect(await prisma.campsiteEdit.count({ where: { campsiteId: c.id } })).toBe(0)
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { actorId: owner.id, action: "campsite.owner_update", targetId: c.id } })
    expect(audit.metadata).toMatchObject({ fields: expect.stringContaining("hasWater") })
  })

  it("sahip notu yine moderatöre düşer (bilgi uygulanır, kayıtta alan yok)", async () => {
    const owner = await mkUser(userIds, "clow2")
    const c = await mkCamp(campIds, "cl6")
    await prisma.campsite.update({ where: { id: c.id }, data: { ownerId: owner.id } })
    const res = await submitCampsiteEdit(actor(owner), c.slug, edit({ hasToilet: "true", note: "Kapanış saati değişti" }))
    expect(res.applied).toBe(true)
    expect(res.id).not.toBe("")
    expect((await prisma.campsite.findUniqueOrThrow({ where: { id: c.id } })).hasToilet).toBe(true)
    expect(await prisma.campsiteEdit.findMany({ where: { campsiteId: c.id } })).toEqual([expect.objectContaining({ changes: {}, note: "Kapanış saati değişti", status: "PENDING" })])
  })

  it("sahip olmayanın güncellemesi kuyruğa düşer, kamp değişmez", async () => {
    const owner = await mkUser(userIds, "clow3")
    const c = await mkCamp(campIds, "cl7")
    await prisma.campsite.update({ where: { id: c.id }, data: { ownerId: owner.id } })
    const res = await submitCampsiteEdit(actor(b), c.slug, edit({ hasWater: "true" }))
    expect(res.applied).toBe(false)
    expect(res.id).not.toBe("")
    expect((await prisma.campsite.findUniqueOrThrow({ where: { id: c.id } })).hasWater).toBeNull()
    expect(await prisma.campsiteEdit.count({ where: { campsiteId: c.id, status: "PENDING" } })).toBe(1)
    expect(await prisma.auditLog.count({ where: { actorId: b.id, action: "campsite.owner_update" } })).toBe(0)
  })
})

describe("gizlilik", () => {
  it("herkese açık kamp okumasında yalnızca 'doğrulanmış işletme' bayrağı var; sahip/başvuru bilgisi yok", async () => {
    const owner = await mkUser(userIds, "clpriv")
    const c = await mkCamp(campIds, "cl8")
    await setCampsiteLocation(c.id, { lat: 36.9, lng: 30.7 })
    const cl = await submitCampsiteClaim(actor(owner), c.slug, { ...input, contactName: "Gizli Kişi", phone: "0555 123 45 67", note: "gizli not" })
    const before = await loadCampsiteBySlug(c.slug)
    expect(before.type === "found" && before.campsite.verifiedOwner).toBe(false)
    await approveCampsiteClaim(actor(mod), { id: cl.id })
    const res = await loadCampsiteBySlug(c.slug)
    if (res.type !== "found") throw new Error("kamp bulunamadı")
    expect(res.campsite.verifiedOwner).toBe(true)
    const json = JSON.stringify(res.campsite)
    for (const secret of [owner.id, "Gizli Kişi", "0555 123 45 67", "gizli not", owner.username, "ownerId"]) expect(json).not.toContain(secret)
  })
})

describe("sahiplik koşulları (anında uygulama yalnızca geçerli sahibe)", () => {
  const setup = async (key: string, userData: Record<string, unknown> = {}, campData: Record<string, unknown> = {}) => {
    const owner = await mkUser(userIds, `o${key}`)
    const c = await mkCamp(campIds, `own${key}`)
    await prisma.campsite.update({ where: { id: c.id }, data: { ownerId: owner.id, ...campData } })
    if (Object.keys(userData).length) await prisma.user.update({ where: { id: owner.id }, data: userData })
    return { owner, c }
  }
  const unchanged = async (id: string) => expect((await prisma.campsite.findUniqueOrThrow({ where: { id } })).hasWater).toBeNull()

  it("askıya alınmış sahip: anında uygulanmaz", async () => {
    const { owner, c } = await setup("s1", { status: "SUSPENDED" })
    await expect(submitCampsiteEdit({ ...actor(owner), status: "SUSPENDED" }, c.slug, edit({ hasWater: "true" }))).rejects.toThrow()
    await unchanged(c.id)
  })
  it("silinmiş sahip: anında uygulanmaz", async () => {
    const { owner, c } = await setup("s2", { status: "DELETED" })
    await expect(submitCampsiteEdit({ ...actor(owner), status: "DELETED" }, c.slug, edit({ hasWater: "true" }))).rejects.toThrow()
    await unchanged(c.id)
  })
  it("sahipliği kaldırılmış eski sahip: kuyruğa düşer, uygulanmaz", async () => {
    const { owner, c } = await setup("s3")
    await prisma.campsite.update({ where: { id: c.id }, data: { ownerId: null } })
    expect(await isCampsiteOwner(c.slug, owner.id)).toBe(false)
    const res = await submitCampsiteEdit(actor(owner), c.slug, edit({ hasWater: "true" }))
    expect(res.applied).toBe(false)
    await unchanged(c.id)
  })
  it("HIDDEN kamp: sahip bile olsa uygulanmaz", async () => {
    const { owner, c } = await setup("s4", {}, { status: "HIDDEN" })
    await expect(submitCampsiteEdit(actor(owner), c.slug, edit({ hasWater: "true" }))).rejects.toThrow()
    await unchanged(c.id)
    expect(await isCampsiteOwner(c.slug, owner.id)).toBe(false)
  })
  it("gönderim sırasında sahiplik kalkarsa CampsiteOwnerLostError; kamp değişmez", async () => {
    const { owner, c } = await setup("s5")
    let pending: Promise<unknown> = Promise.resolve()
    // Kamp satırı kilitliyken gönderim başlar (sahipli okur, kilitte bekler); kilit tutan işlem sahipliği kaldırıp commit eder.
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Campsite" WHERE "id" = ${c.id} FOR UPDATE`
      pending = submitCampsiteEdit(actor(owner), c.slug, edit({ hasWater: "true" })).catch((e) => e)
      await new Promise((r) => setTimeout(r, 400))
      await tx.campsite.update({ where: { id: c.id }, data: { ownerId: null } })
    })
    expect(await pending).toBeInstanceOf(CampsiteOwnerLostError)
    await unchanged(c.id)
  })
})
