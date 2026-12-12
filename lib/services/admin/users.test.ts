/** Entegrasyon testi: dev DB + MinIO gerekir. E-posta gönderimi sahte (Mailpit'e gitmez). */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

const sent: { to: string; subject: string; text: string; html: string }[] = []
vi.mock("@/lib/mail", async (orig) => {
  const actual = await orig<typeof import("@/lib/mail")>()
  return {
    ...actual,
    sendMailSafe: async (to: string, content: { subject: string; text: string; html: string }) => {
      sent.push({ to, subject: content.subject, text: content.text, html: content.html })
      return true
    },
  }
})

import { ForbiddenError } from "@/lib/authz"
import { prisma } from "@/lib/db"
import { assertAnotherAdmin, LastAdminError, lockActiveAdmins } from "@/lib/services/account"
import { listModerationHistory } from "./audit"
import {
  ConfirmMismatchError,
  deleteUserAsAdmin,
  getUserDetail,
  listUsers,
  setUserRole,
  suspendUser,
  unsuspendUser,
  UserUnavailableError,
  warnUser,
} from "./users"
import { actor, cleanup, mkCamp, mkReport, mkReview, mkUser } from "./test-helpers"

const userIds: string[] = []
const campIds: string[] = []
let admin: Awaited<ReturnType<typeof mkUser>>
let admin2: Awaited<ReturnType<typeof mkUser>>
let mod: Awaited<ReturnType<typeof mkUser>>
let mod2: Awaited<ReturnType<typeof mkUser>>
let victim: Awaited<ReturnType<typeof mkUser>>
const mailTo = (to: string) => sent.filter((m) => m.to === to)

beforeAll(async () => {
  admin = await mkUser(userIds, "adm", { role: "ADMIN" })
  admin2 = await mkUser(userIds, "adm2", { role: "ADMIN" })
  mod = await mkUser(userIds, "mod", { role: "MODERATOR" })
  mod2 = await mkUser(userIds, "mod2", { role: "MODERATOR" })
  victim = await mkUser(userIds, "vic")
})

afterAll(async () => {
  await cleanup({ userIds, campIds })
  await prisma.$disconnect()
})

describe("uyar", () => {
  it("MOD_WARNING bildirimi + e-posta; denetim kaydında mesaj metni yok; moderatör moderatörü/admini/kendini uyaramaz", async () => {
    const message = "Forumda hakaret içeren ifadeler kullandın, lütfen dikkat et."
    const res = await warnUser(actor(mod), { userId: victim.id, message, ip: "5.5.5.5" })
    expect(res.tags).toContain(`user:${victim.id}`)
    const n = await prisma.notification.findFirstOrThrow({ where: { userId: victim.id, type: "MOD_WARNING" } })
    expect(n.payload).toEqual({ message })
    await vi.waitFor(() => expect(mailTo(victim.email)).toHaveLength(1))
    expect(mailTo(victim.email)[0].text).toContain(message)
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { targetId: victim.id, action: "user.warn" } })
    expect(audit).toMatchObject({ actorId: mod.id, ip: "5.5.5.5" })
    expect(JSON.stringify(audit)).not.toContain("hakaret")
    expect(JSON.stringify(audit)).not.toContain("@test.local")

    for (const t of [mod2, admin, mod]) await expect(warnUser(actor(mod), { userId: t.id, message })).rejects.toBeInstanceOf(ForbiddenError)
    await expect(warnUser(actor(admin), { userId: admin.id, message })).rejects.toBeInstanceOf(ForbiddenError)
    // Admin moderatörü uyarabilir
    await warnUser(actor(admin), { userId: mod2.id, message })
  })
})

describe("askıya al", () => {
  it("süre/gerekçe/e-posta; oturum geçerliliği değişmez; askı kaldırma; moderatör moderatörü askıya alamaz", async () => {
    const before = (await prisma.user.findUniqueOrThrow({ where: { id: victim.id } })).sessionsValidAfter
    const res = await suspendUser(actor(mod), { userId: victim.id, duration: "7d", reason: "Tekrarlanan spam paylaşımları", ip: "unknown" })
    expect(res.tags).toEqual(expect.arrayContaining([`user:${victim.id}`, `user:name:${victim.username}`]))
    const row = await prisma.user.findUniqueOrThrow({ where: { id: victim.id } })
    expect(row.status).toBe("SUSPENDED")
    expect(row.sessionsValidAfter).toEqual(before)
    const days = (row.suspendedUntil!.getTime() - Date.now()) / 86_400_000
    expect(days).toBeGreaterThan(6.99)
    expect(days).toBeLessThan(7.01)
    await vi.waitFor(() => expect(mailTo(victim.email).some((m) => m.subject.includes("askıya"))).toBe(true))
    expect(mailTo(victim.email).find((m) => m.subject.includes("askıya"))!.text).toContain("Tekrarlanan spam paylaşımları")
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { targetId: victim.id, action: "user.suspend" } })
    expect(audit.metadata).toMatchObject({ duration: "7d", reason: "Tekrarlanan spam paylaşımları", targetUserId: victim.id })

    await expect(suspendUser(actor(mod), { userId: mod2.id, duration: "1d", reason: "deneme" })).rejects.toBeInstanceOf(ForbiddenError)
    await expect(suspendUser(actor(mod), { userId: admin.id, duration: "1d", reason: "deneme" })).rejects.toBeInstanceOf(ForbiddenError)

    await unsuspendUser(actor(mod), { userId: victim.id })
    expect(await prisma.user.findUniqueOrThrow({ where: { id: victim.id } })).toMatchObject({ status: "ACTIVE", suspendedUntil: null })
    await expect(unsuspendUser(actor(mod), { userId: victim.id })).rejects.toBeInstanceOf(UserUnavailableError)

    await suspendUser(actor(admin), { userId: victim.id, duration: "forever", reason: "Süresiz askı gerekçesi" })
    expect(await prisma.user.findUniqueOrThrow({ where: { id: victim.id } })).toMatchObject({ status: "SUSPENDED", suspendedUntil: null })
    await unsuspendUser(actor(admin), { userId: victim.id })
  })

  it("moderatör bayat oturum rolüyle de olsa DB'deki güncel rolü kullanılır: yetkisi alınmış aktör askıya alamaz", async () => {
    const m = await mkUser(userIds, "stale", { role: "MODERATOR" })
    const stale = actor({ id: m.id, role: "MODERATOR" })
    await prisma.user.update({ where: { id: m.id }, data: { role: "MEMBER" } })
    await expect(suspendUser(stale, { userId: victim.id, duration: "1d", reason: "yetkisiz deneme" })).rejects.toBeInstanceOf(ForbiddenError)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: victim.id } })).status).toBe("ACTIVE")
  })
})

describe("rol", () => {
  it("yalnızca admin; kendi rolünü değiştiremez; AuditLog eski/yeni rol", async () => {
    await expect(setUserRole(actor(mod), { userId: victim.id, role: "MODERATOR" })).rejects.toBeInstanceOf(ForbiddenError)
    await expect(setUserRole(actor(admin), { userId: admin.id, role: "MEMBER" })).rejects.toBeInstanceOf(ForbiddenError)
    const r = await setUserRole(actor(admin), { userId: victim.id, role: "MODERATOR" })
    expect(r.changed).toBe(true)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: victim.id } })).role).toBe("MODERATOR")
    expect((await setUserRole(actor(admin), { userId: victim.id, role: "MODERATOR" })).changed).toBe(false)
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { targetId: victim.id, action: "user.role" } })
    expect(audit.metadata).toMatchObject({ from: "MEMBER", to: "MODERATOR" })
    await setUserRole(actor(admin), { userId: victim.id, role: "MEMBER" })
  })

  it("iki admin eşzamanlı birbirini düşürürse yalnızca biri başarır (aktör kilit altında yeniden okunur)", async () => {
    const results = await Promise.allSettled([
      setUserRole(actor(admin), { userId: admin2.id, role: "MEMBER" }),
      setUserRole(actor(admin2), { userId: admin.id, role: "MEMBER" }),
    ])
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1)
    const failed = results.find((r) => r.status === "rejected") as PromiseRejectedResult
    expect(failed.reason instanceof ForbiddenError || failed.reason instanceof LastAdminError).toBe(true)
    const left = await prisma.user.count({ where: { id: { in: [admin.id, admin2.id] }, role: "ADMIN" } })
    expect(left).toBe(1)
    // Eski duruma getir (sonraki testler iki admine ihtiyaç duyar)
    await prisma.user.updateMany({ where: { id: { in: [admin.id, admin2.id] } }, data: { role: "ADMIN" } })
  })

  it("son aktif admin düşürülemez / silinemez (geri alınan transaction'da, diğer adminler düşürülmüş gibi)", async () => {
    class Rollback extends Error {}
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.user.updateMany({ where: { role: "ADMIN", id: { not: admin.id } }, data: { role: "MEMBER" } })
        const admins = await lockActiveAdmins(tx)
        expect(admins).toEqual([admin.id])
        expect(() => assertAnotherAdmin(admins, admin.id)).toThrow(LastAdminError)
        throw new Rollback()
      }),
    ).rejects.toBeInstanceOf(Rollback)
    expect(await prisma.user.count({ where: { id: { in: [admin.id, admin2.id] }, role: "ADMIN" } })).toBe(2)
  })
})

describe("eşzamanlı yönetici silme / askı", () => {
  it("iki admin birbirini aynı anda silerse deadlock olmaz, yalnızca biri başarır", async () => {
    const a = await mkUser(userIds, "cda", { role: "ADMIN" })
    const b = await mkUser(userIds, "cdb", { role: "ADMIN" })
    const results = await Promise.allSettled([
      deleteUserAsAdmin(actor(a), { userId: b.id, confirmUsername: b.username, contentMode: "anonymize" }),
      deleteUserAsAdmin(actor(b), { userId: a.id, confirmUsername: a.username, contentMode: "anonymize" }),
    ])
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1)
    const failed = results.find((r) => r.status === "rejected") as PromiseRejectedResult
    expect(failed.reason instanceof ForbiddenError || failed.reason instanceof LastAdminError || failed.reason instanceof UserUnavailableError).toBe(true)
    expect(String(failed.reason?.message ?? "")).not.toMatch(/deadlock/i)
  })

  it("iki admin birbirini aynı anda askıya alırsa yalnızca biri başarır; aktif admin kalır", async () => {
    const a = await mkUser(userIds, "csa", { role: "ADMIN" })
    const b = await mkUser(userIds, "csb", { role: "ADMIN" })
    const results = await Promise.allSettled([
      suspendUser(actor(a), { userId: b.id, duration: "1d", reason: "karşılıklı deneme" }),
      suspendUser(actor(b), { userId: a.id, duration: "1d", reason: "karşılıklı deneme" }),
    ])
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1)
    expect(await prisma.user.count({ where: { id: { in: [a.id, b.id] }, status: "ACTIVE" } })).toBe(1)
  })
})

describe("kullanıcı listesi ve detay", () => {
  it("giriş yöntemi: Google, e-posta ya da ikisi; yalnızca admin görür ve şifre özeti çıktıda yok", async () => {
    const g = await mkUser(userIds, "gog")
    await prisma.user.update({ where: { id: g.id }, data: { passwordHash: null } })
    await prisma.account.create({ data: { userId: g.id, type: "oidc", provider: "google", providerAccountId: `g-${g.id}` } })
    const methods = async () => (await listUsers(actor(admin), { q: g.username })).items[0].signInMethods
    expect(await methods()).toEqual(["GOOGLE"])
    await prisma.user.update({ where: { id: g.id }, data: { passwordHash: "gizli-ozet" } })
    expect(await methods()).toEqual(["GOOGLE", "PASSWORD"])
    const detail = await getUserDetail(actor(admin), g.id)
    expect(detail!.signInMethods).toEqual(["GOOGLE", "PASSWORD"])
    expect(JSON.stringify(detail)).not.toContain("gizli-ozet")
    expect("signInMethods" in (await listUsers(actor(mod), { q: g.username })).items[0]).toBe(false)
    await prisma.account.deleteMany({ where: { userId: g.id } })
    expect(await methods()).toEqual(["PASSWORD"])
  })

  it("moderatör çıktısında e-posta anahtarı hiç yok ve e-postayla aranamaz; admin görür ve arar", async () => {
    const camp = await mkCamp(campIds, "ul")
    const r = await mkReview(camp.id, victim.id, 3)
    await mkReport(mod.id, "REVIEW", r.id)
    await mkReport(mod.id, "USER", victim.id, "HAKARET")

    const asMod = await listUsers(actor(mod), { q: victim.username })
    const row = asMod.items.find((u) => u.id === victim.id)!
    expect(row).toMatchObject({ username: victim.username, role: "MEMBER", status: "ACTIVE", reviewCount: 1, openReportCount: 2 })
    expect("email" in row).toBe(false)
    expect(JSON.stringify(asMod)).not.toContain("@test.local")
    expect((await listUsers(actor(mod), { q: victim.email })).items).toHaveLength(0)

    const asAdmin = await listUsers(actor(admin), { q: victim.email })
    expect(asAdmin.items.map((u) => u.id)).toEqual([victim.id])
    expect(asAdmin.items[0].email).toBe(victim.email)
    expect((await listUsers(actor(admin), { q: victim.username, role: "MODERATOR" })).items).toHaveLength(0)
    expect((await listUsers(actor(admin), { q: victim.username, status: "ACTIVE" })).total).toBe(1)

    const detailMod = await getUserDetail(actor(mod), victim.id)
    expect(detailMod).not.toBeNull()
    expect("email" in detailMod!).toBe(false)
    expect(JSON.stringify(detailMod)).not.toContain("@test.local")
    expect(detailMod!.reports).toHaveLength(2)
    expect(detailMod!.recentReviews[0]).toMatchObject({ campsiteName: camp.name, href: `/kamp/${camp.slug}#y-${r.id}` })
    expect(detailMod!.abilities).toEqual({ warn: true, suspend: true, unsuspend: false, assignRole: false, delete: false })
    expect(detailMod!.history.some((h) => h.action === "user.warn")).toBe(true)
    const detailAdmin = await getUserDetail(actor(admin), victim.id)
    expect(detailAdmin!.email).toBe(victim.email)
    expect(detailAdmin!.abilities).toMatchObject({ assignRole: true, delete: true })
    expect((await getUserDetail(actor(mod), mod2.id))!.abilities).toMatchObject({ warn: false, suspend: false })

    const hist = await listModerationHistory(actor(mod), victim.id)
    expect(hist.map((h) => h.action)).toEqual(expect.arrayContaining(["user.warn", "user.suspend", "user.unsuspend", "user.role"]))
    expect(JSON.stringify(hist)).not.toContain('"ip"')
  })
})

describe("hesabı sil (admin)", () => {
  it("onay metni, rol; anonimleştirir, user.delete aktör admin; e-posta gider; moderatör silemez", async () => {
    const doomed = await mkUser(userIds, "doom")
    const email = doomed.email
    await expect(deleteUserAsAdmin(actor(mod), { userId: doomed.id, confirmUsername: doomed.username, contentMode: "anonymize" })).rejects.toBeInstanceOf(ForbiddenError)
    await expect(deleteUserAsAdmin(actor(admin), { userId: doomed.id, confirmUsername: "yanlis", contentMode: "anonymize" })).rejects.toBeInstanceOf(ConfirmMismatchError)
    await expect(deleteUserAsAdmin(actor(admin), { userId: admin.id, confirmUsername: admin.username, contentMode: "anonymize" })).rejects.toBeInstanceOf(ForbiddenError)
    const res = await deleteUserAsAdmin(actor(admin), { userId: doomed.id, confirmUsername: `@${doomed.username.toUpperCase()}`, contentMode: "delete", ip: "7.7.7.7" })
    expect(res.tags).toEqual(expect.arrayContaining([`user:${doomed.id}`, `user:name:${doomed.username}`]))
    expect(await prisma.user.findUniqueOrThrow({ where: { id: doomed.id } })).toMatchObject({ status: "DELETED", displayName: "Silinmiş üye" })
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { targetId: doomed.id, action: "user.delete" } })
    expect(audit).toMatchObject({ actorId: admin.id, ip: "7.7.7.7" })
    expect(await prisma.auditLog.count({ where: { targetId: doomed.id, action: "user.self_delete" } })).toBe(0)
    await vi.waitFor(() => expect(mailTo(email).some((m) => m.subject.includes("silindi"))).toBe(true))
    await expect(deleteUserAsAdmin(actor(admin), { userId: doomed.id, confirmUsername: doomed.username, contentMode: "anonymize" })).rejects.toBeInstanceOf(UserUnavailableError)
  })
})
