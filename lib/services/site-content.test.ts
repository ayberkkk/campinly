/** Entegrasyon testi: dev DB gerekir. Gerçek "landing" kaydına dokunmaz (ayrı anahtar). */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { ForbiddenError } from "@/lib/authz"
import { currentValues } from "@/lib/content/landing-fields"
import { prisma } from "@/lib/db"
import { actor, cleanup, mkUser, run } from "./admin/test-helpers"
import { ContentConflictError, getLandingEditor, LandingValidationError, saveLandingContent } from "./site-content"

const KEY = `test-landing-${run}`
const userIds: string[] = []
let admin: Awaited<ReturnType<typeof mkUser>>
let mod: Awaited<ReturnType<typeof mkUser>>

beforeAll(async () => {
  admin = await mkUser(userIds, "cmsadm", { role: "ADMIN" })
  mod = await mkUser(userIds, "cmsmod", { role: "MODERATOR" })
})

afterAll(async () => {
  await prisma.siteContent.deleteMany({ where: { key: KEY } })
  await prisma.auditLog.deleteMany({ where: { targetId: KEY } })
  await cleanup({ userIds, campIds: [] })
  await prisma.$disconnect()
})

describe("site metinleri kaydı", () => {
  it("moderatör okuyamaz ve kaydedemez", async () => {
    await expect(getLandingEditor(actor(mod), KEY)).rejects.toBeInstanceOf(ForbiddenError)
    await expect(saveLandingContent(actor(mod), { content: currentValues({ values: {}, faq: null }), baseUpdatedAt: null }, KEY)).rejects.toBeInstanceOf(ForbiddenError)
  })

  it("değişiklik yoksa kayıt yazılmaz", async () => {
    const res = await saveLandingContent(actor(admin), { content: currentValues({ values: {}, faq: null }), baseUpdatedAt: null }, KEY)
    expect(res.changed).toBe(false)
    expect(await prisma.siteContent.findUnique({ where: { key: KEY } })).toBeNull()
  })

  it("geçersiz içerik reddedilir", async () => {
    const content = currentValues({ values: {}, faq: null })
    content.values["hero.title"] = ""
    await expect(saveLandingContent(actor(admin), { content, baseUpdatedAt: null }, KEY)).rejects.toBeInstanceOf(LandingValidationError)
  })

  it("yalnızca farkları saklar, denetim kaydı yazar, eski sürümle kayıt çakışma verir", async () => {
    const ed = await getLandingEditor(actor(admin), KEY)
    expect(ed.updatedAt).toBeNull()
    const content = { values: { ...ed.values, "finalCta.heading": "Sıradaki kamp nerede?" }, faq: ed.faq.slice(0, 2) }
    const res = await saveLandingContent(actor(admin), { content, baseUpdatedAt: ed.updatedAt, ip: "127.0.0.1" }, KEY)
    expect(res.changed).toBe(true)
    const row = await prisma.siteContent.findUnique({ where: { key: KEY } })
    expect(row?.value).toEqual({ values: { "finalCta.heading": "Sıradaki kamp nerede?" }, faq: ed.faq.slice(0, 2) })
    const audit = await prisma.auditLog.findFirst({ where: { targetId: KEY, action: "site_content.update" } })
    expect(audit?.metadata).toEqual({ changedFields: 1, faqChanged: true })

    // Eski sürümle (null) ikinci kayıt: çakışma.
    await expect(saveLandingContent(actor(admin), { content: { ...content, values: { ...content.values, "finalCta.body": "Başka" } }, baseUpdatedAt: null }, KEY)).rejects.toBeInstanceOf(ContentConflictError)

    // Güncel sürümle varsayılana dönüş: farklar boşalır.
    const back = await getLandingEditor(actor(admin), KEY)
    expect(back.values["finalCta.heading"]).toBe("Sıradaki kamp nerede?")
    const reset = await saveLandingContent(actor(admin), { content: { values: { ...back.values, "finalCta.heading": back.defaults["finalCta.heading"] }, faq: back.defaultFaq }, baseUpdatedAt: back.updatedAt }, KEY)
    expect(reset.changed).toBe(true)
    expect((await prisma.siteContent.findUnique({ where: { key: KEY } }))?.value).toEqual({ values: {}, faq: null })
  })
})
