/** Entegrasyon testi: dev DB gerekir. */
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { ForbiddenError } from "@/lib/authz"
import { prisma } from "@/lib/db"
import { listAuditActions, listAuditLog, summarizeAuditMetadata, writeAudit } from "./audit"
import { actor, cleanup, mkUser } from "./test-helpers"

const userIds: string[] = []
let admin: Awaited<ReturnType<typeof mkUser>>
let mod: Awaited<ReturnType<typeof mkUser>>
let target: Awaited<ReturnType<typeof mkUser>>

beforeAll(async () => {
  admin = await mkUser(userIds, "adm", { role: "ADMIN" })
  mod = await mkUser(userIds, "mod", { role: "MODERATOR" })
  target = await mkUser(userIds, "tgt")
  await prisma.$transaction(async (tx) => {
    await writeAudit(tx, { actorId: mod.id, action: "user.suspend", targetType: "USER", targetId: target.id, metadata: { targetUserId: target.id, duration: "7d", reason: "spam", skipped: undefined }, ip: "8.8.8.8" })
    await writeAudit(tx, { actorId: mod.id, action: "review.hide", targetType: "REVIEW", targetId: "rev123456789012345", metadata: { targetUserId: target.id, resolvedReports: 3 }, ip: "unknown" })
    await writeAudit(tx, { actorId: admin.id, action: "bilinmeyen.kod", targetType: "X", targetId: "x1" })
  })
})

afterAll(async () => {
  await cleanup({ userIds, campIds: [] })
  await prisma.$disconnect()
})

describe("writeAudit", () => {
  it("ip 'unknown' yazılmaz, tanımsız metadata alanları atılır", async () => {
    const rows = await prisma.auditLog.findMany({ where: { actorId: mod.id }, orderBy: { createdAt: "asc" } })
    expect(rows[0].ip).toBe("8.8.8.8")
    expect(rows[1].ip).toBeNull()
    expect(rows[0].metadata).toEqual({ targetUserId: target.id, duration: "7d", reason: "spam" })
  })
})

describe("listAuditLog", () => {
  it("yalnızca admin; moderatör ForbiddenError", async () => {
    await expect(listAuditLog(actor(mod), {})).rejects.toBeInstanceOf(ForbiddenError)
    await expect(listAuditActions(actor(mod))).rejects.toBeInstanceOf(ForbiddenError)
  })

  it("etiket, özet ve bağlantı; IP döndürülmez; filtreler çalışır", async () => {
    const all = await listAuditLog(actor(admin), { actor: mod.username })
    expect(all.total).toBe(2)
    const sus = all.items.find((i) => i.action === "user.suspend")!
    expect(sus).toMatchObject({ actionLabel: "Üye askıya alındı", targetHref: `/admin/kullanicilar/${target.id}`, actor: { username: mod.username } })
    expect(sus.summary).toBe("Gerekçe: spam · Süre: 7 gün")
    const hide = all.items.find((i) => i.action === "review.hide")!
    expect(hide).toMatchObject({ actionLabel: "Yorum gizlendi", targetHref: null, summary: "3 şikâyet kapandı" })
    expect(JSON.stringify(all)).not.toContain("8.8.8.8")
    expect(JSON.stringify(all)).not.toContain('"ip"')

    expect((await listAuditLog(actor(admin), { action: "review.hide", actor: mod.username })).total).toBe(1)
    // Hedef kullanıcı: hem USER hedefli hem içeriğinin yazarı olarak ilgili kayıtlar
    expect((await listAuditLog(actor(admin), { targetUser: `@${target.username}` })).total).toBe(2)
    expect((await listAuditLog(actor(admin), { actor: "yok-boyle-biri" })).total).toBe(0)

    const unknown = await listAuditLog(actor(admin), { actor: admin.username })
    expect(unknown.items[0]).toMatchObject({ action: "bilinmeyen.kod", actionLabel: "bilinmeyen.kod", summary: null })
    expect((await listAuditActions(actor(admin))).find((a) => a.action === "user.suspend")?.label).toBe("Üye askıya alındı")
  })

  it("sayfa numarası kıstırılır, yeniden eskiye sıralı", async () => {
    const page = await listAuditLog(actor(admin), { page: 9999 })
    expect(page.page).toBe(page.pageCount)
    const first = await listAuditLog(actor(admin), { page: 1 })
    const times = first.items.map((i) => i.createdAt)
    expect([...times].sort().reverse()).toEqual(times)
  })
})

describe("summarizeAuditMetadata", () => {
  it("rol ve içerik modu; boş/yanlış tip null", () => {
    expect(summarizeAuditMetadata({ from: "MEMBER", to: "ADMIN" })).toBe("Rol: Üye → Yönetici")
    expect(summarizeAuditMetadata({ contentMode: "delete" })).toBe("İçerikler silindi")
    expect(summarizeAuditMetadata(null)).toBeNull()
    expect(summarizeAuditMetadata([1])).toBeNull()
    expect(summarizeAuditMetadata({ reason: "x".repeat(300) })!.length).toBeLessThan(220)
  })
})
