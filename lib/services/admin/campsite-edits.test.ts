/** Entegrasyon testi: dev DB gerekir. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { ForbiddenError } from "@/lib/authz"
import { prisma } from "@/lib/db"
import { deleteAccount, exportUserData } from "@/lib/services/account"
import { CampsiteEditEmptyError, CampsiteEditForbiddenError, CampsiteEditLinkError, CampsiteEditNotFoundError, submitCampsiteEdit } from "@/lib/services/campsite-edit"
import { listNotifications } from "@/lib/services/notifications"
import { campsiteEditProposalSchema, editDiff, readChanges } from "@/lib/validation/campsite-edit"
import { approveCampsiteEdit, listCampsiteEdits, rejectCampsiteEdit } from "./campsite-edits"
import { EditSelectionError, SuggestionStateError } from "./errors"
import { mergeCampsites } from "./merge"
import { actor, cleanup, mkCamp, mkUser } from "./test-helpers"

const userIds: string[] = []
const campIds: string[] = []
let mod: Awaited<ReturnType<typeof mkUser>>
let admin: Awaited<ReturnType<typeof mkUser>>
let member: Awaited<ReturnType<typeof mkUser>>

const form = (over: Record<string, string> = {}) =>
  campsiteEditProposalSchema.parse({
    hasWater: "", hasElectricity: "", hasShower: "", hasToilet: "", petsAllowed: "", tentsAllowed: "", caravansAllowed: "",
    fee: "UNKNOWN", feeNote: "", name: "", phone: "", website: "", openingHours: "", note: "", ...over,
  })

beforeAll(async () => {
  mod = await mkUser(userIds, "emod", { role: "MODERATOR" })
  admin = await mkUser(userIds, "eadm", { role: "ADMIN" })
  member = await mkUser(userIds, "emem", { approvedPostCount: 0 })
})
afterAll(async () => {
  await cleanup({ userIds, campIds })
  await prisma.$disconnect()
})

describe("fark hesabı", () => {
  it("boş ve aynı değerler atlanır; false gerçek bir cevaptır", () => {
    const cur = { hasWater: true, hasElectricity: null, hasShower: null, hasToilet: null, petsAllowed: null, tentsAllowed: null, caravansAllowed: null, fee: "UNKNOWN", feeNote: null, name: "Kamp", phone: null, website: "ornek.com", openingHours: null }
    expect(editDiff(form({ hasWater: "true", hasShower: "false", fee: "PAID", name: "Kamp", website: "https://ornek.com" }), cur)).toEqual({ hasShower: false, fee: "PAID" })
    expect(editDiff(form(), cur)).toEqual({})
  })
  it("kayıttan yalnızca bilinen alanlar okunur; kötü girdi reddedilir", () => {
    expect(readChanges({ hasWater: true, status: "HIDDEN", fee: 3 })).toEqual({ hasWater: true })
    expect(() => form({ website: "javascript:alert(1)" })).toThrow()
    expect(() => form({ name: "ab" })).toThrow()
  })
})

describe("gönderim ve onay", () => {
  it("onaya kadar kamp değişmez; yeni gönderim eskisinin yerine geçer; yalnızca seçilen alan işlenir ve kilitlenir", async () => {
    const c = await mkCamp(campIds, "ed1")
    await submitCampsiteEdit(actor(member), c.slug, form({ hasWater: "true" }))
    const second = await submitCampsiteEdit(actor(member), c.slug, form({ hasWater: "true", hasShower: "false", fee: "PAID" }))
    expect(await prisma.campsiteEdit.count({ where: { campsiteId: c.id } })).toBe(1)
    expect(await prisma.campsite.findUnique({ where: { id: c.id } })).toMatchObject({ hasWater: null, fee: "UNKNOWN" })

    await expect(listCampsiteEdits(actor(member))).rejects.toBeInstanceOf(ForbiddenError)
    await expect(approveCampsiteEdit(actor(member), { id: second.id, fields: ["hasWater"] })).rejects.toBeInstanceOf(ForbiddenError)
    await expect(approveCampsiteEdit(actor(mod), { id: second.id, fields: [] })).rejects.toBeInstanceOf(EditSelectionError)

    const res = await approveCampsiteEdit(actor(mod), { id: second.id, fields: ["hasWater", "fee", "phone"] })
    expect(res.applied.sort()).toEqual(["fee", "hasWater"])
    const after = await prisma.campsite.findUniqueOrThrow({ where: { id: c.id } })
    expect(after).toMatchObject({ hasWater: true, fee: "PAID", hasShower: null })
    expect(after.lockedFields.sort()).toEqual(["fee", "hasWater"])
    expect((await prisma.user.findUniqueOrThrow({ where: { id: member.id } })).approvedPostCount).toBe(1)
    expect((await listNotifications(member.id, 1)).items[0]).toMatchObject({ type: "CAMPSITE_EDIT_APPROVED", href: `/kamp/${c.slug}` })
    await expect(approveCampsiteEdit(actor(mod), { id: second.id, fields: ["hasWater"] })).rejects.toBeInstanceOf(SuggestionStateError)
  })

  it("red kampı değiştirmez, gerekçe üyeye gider", async () => {
    const c = await mkCamp(campIds, "ed2")
    const e = await submitCampsiteEdit(actor(member), c.slug, form({ hasToilet: "true" }))
    await rejectCampsiteEdit(actor(mod), { id: e.id, reason: "UNVERIFIED" })
    expect((await prisma.campsite.findUniqueOrThrow({ where: { id: c.id } })).hasToilet).toBeNull()
    expect((await listNotifications(member.id, 1)).items[0]).toMatchObject({ type: "CAMPSITE_EDIT_REJECTED", message: "Bilgiyi doğrulayamadık" })
  })

  it("boş gönderim, metinde bağlantı, yayında olmayan kamp ve yetkisiz üye reddedilir; yalnız not geçerlidir", async () => {
    const c = await mkCamp(campIds, "ed3")
    await expect(submitCampsiteEdit(actor(member), c.slug, form())).rejects.toBeInstanceOf(CampsiteEditEmptyError)
    await expect(submitCampsiteEdit(actor(member), c.slug, form({ feeNote: "bak https://kotu.shop" }))).rejects.toBeInstanceOf(CampsiteEditLinkError)
    await expect(submitCampsiteEdit({ ...actor(member), emailVerified: false }, c.slug, form({ hasWater: "true" }))).rejects.toBeInstanceOf(CampsiteEditForbiddenError)
    const n = await submitCampsiteEdit(actor(member), c.slug, form({ note: "Burası kapanmış." }))
    expect((await approveCampsiteEdit(actor(mod), { id: n.id, fields: [] })).applied).toEqual([])
    await prisma.campsite.update({ where: { id: c.id }, data: { status: "HIDDEN" } })
    await expect(submitCampsiteEdit(actor(member), c.slug, form({ hasWater: "true" }))).rejects.toBeInstanceOf(CampsiteEditNotFoundError)
  })
})

describe("birleştirme ve KVKK", () => {
  it("bekleyen düzeltme birleştirmede kalan kampa taşınır; dışa aktarımda görünür; hesap silinince silinir", async () => {
    const keep = await mkCamp(campIds, "ed4")
    const drop = await mkCamp(campIds, "ed5")
    const u = await mkUser(userIds, "edel")
    const e = await submitCampsiteEdit(actor(u), drop.slug, form({ hasElectricity: "true", note: "Gördüm" }))
    await mergeCampsites(actor(admin), { keepId: keep.id, dropId: drop.id })
    expect((await prisma.campsiteEdit.findUniqueOrThrow({ where: { id: e.id } })).campsiteId).toBe(keep.id)
    expect((await exportUserData(u.id))?.campsiteEdits).toEqual([expect.objectContaining({ changes: { hasElectricity: true }, note: "Gördüm", status: "PENDING" })])
    await deleteAccount({ userId: u.id, contentMode: "anonymize" })
    expect(await prisma.campsiteEdit.count({ where: { id: e.id } })).toBe(0)
  })
})
