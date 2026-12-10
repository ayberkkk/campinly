/** Entegrasyon testi: dev DB gerekir. Oturum, önbellek ve e-posta sahte; eylem ve servis mantığı gerçek. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({ actor: null as null | { id: string; role: string; status: string; emailVerified: boolean } }))
vi.mock("@/lib/services/admin/actor", () => ({ getLiveActor: async () => state.actor }))
vi.mock("@/auth", () => ({ auth: vi.fn(async () => null) }))
const tagged = vi.hoisted(() => ({ tags: [] as string[] }))
vi.mock("next/cache", async (orig) => ({ ...(await orig<typeof import("next/cache")>()), updateTag: (t: string) => void tagged.tags.push(t), revalidateTag: vi.fn() }))
vi.mock("@/lib/mail", async (orig) => ({ ...(await orig<typeof import("@/lib/mail")>()), sendMailSafe: async () => true }))

import { prisma } from "@/lib/db"
import { enforceRateLimit, resetRateLimit } from "@/lib/rate-limit"
import { cleanup, mkCamp, mkReport, mkReview, mkUser } from "@/lib/services/admin/test-helpers"
import {
  approvePhotosAction,
  dismissReportsAction,
  moderateContentAction,
  rejectPhotosAction,
  setUserRoleAction,
  suspendUserAction,
  warnUserAction,
} from "./admin"
import { initialActionState } from "./types"

const userIds: string[] = []
const campIds: string[] = []
let admin: Awaited<ReturnType<typeof mkUser>>
let mod: Awaited<ReturnType<typeof mkUser>>
let mod2: Awaited<ReturnType<typeof mkUser>>
let member: Awaited<ReturnType<typeof mkUser>>

const as = (u: { id: string; role: string } | null) => {
  state.actor = u ? { id: u.id, role: u.role, status: "ACTIVE", emailVerified: true } : null
}
function fd(o: Record<string, string | string[]>) {
  const f = new FormData()
  for (const [k, v] of Object.entries(o)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x)
  return f
}

beforeAll(async () => {
  admin = await mkUser(userIds, "adm", { role: "ADMIN" })
  mod = await mkUser(userIds, "mod", { role: "MODERATOR" })
  mod2 = await mkUser(userIds, "mod2", { role: "MODERATOR" })
  member = await mkUser(userIds, "mem")
})
beforeEach(() => {
  state.actor = null
  tagged.tags.length = 0
})
afterAll(async () => {
  for (const id of userIds) await resetRateLimit("admin:action", id)
  await cleanup({ userIds, campIds })
  await prisma.$disconnect()
})

describe("yönetim eylemleri: kapı", () => {
  it("oturum yoksa ve üye için reddeder; veri değişmez", async () => {
    const camp = await mkCamp(campIds, "ac")
    const r = await mkReview(camp.id, member.id, 4)
    const form = fd({ targetType: "REVIEW", targetId: r.id, op: "hide" })
    expect(await moderateContentAction(initialActionState, form)).toMatchObject({ ok: false, message: "Giriş yapmalısın." })
    as(member)
    expect(await moderateContentAction(initialActionState, form)).toMatchObject({ ok: false, message: "Bu işlem için yetkin yok." })
    expect(await warnUserAction(initialActionState, fd({ userId: mod.id, message: "yeterince uzun mesaj burada" }))).toMatchObject({ ok: false })
    expect((await prisma.review.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("PUBLISHED")
    expect(tagged.tags).toEqual([])
  })
})

describe("moderatör eylemleri", () => {
  it("içerik gizle: doğrulama hataları, başarıda etiketler tazelenir ve şikâyetler kapanır", async () => {
    as(mod)
    expect(await moderateContentAction(initialActionState, fd({ targetType: "REVIEW", targetId: "x", op: "hide" }))).toMatchObject({ ok: false, fieldErrors: { targetId: expect.any(Array) } })
    const camp = await mkCamp(campIds, "ac2")
    const r = await mkReview(camp.id, member.id, 4)
    await mkReport(admin.id, "REVIEW", r.id)
    const res = await moderateContentAction(initialActionState, fd({ targetType: "REVIEW", targetId: r.id, op: "hide", reason: "test" }))
    expect(res).toMatchObject({ ok: true })
    expect(res.message).toContain("1 şikâyet kapandı")
    expect(tagged.tags).toEqual(expect.arrayContaining([`campsite:${camp.slug}`, `user:${member.id}`]))
    expect(await moderateContentAction(initialActionState, fd({ targetType: "REVIEW", targetId: r.id, op: "hide" }))).toMatchObject({ ok: false, message: expect.stringContaining("zaten gizli") })
    expect(await moderateContentAction(initialActionState, fd({ targetType: "USER", targetId: member.id, op: "hide" }))).toMatchObject({ ok: false, message: expect.stringContaining("içerik eylemi yok") })
    const row = await prisma.auditLog.findFirstOrThrow({ where: { targetId: r.id, action: "review.hide" } })
    expect(row.actorId).toBe(mod.id)
  })

  it("şikâyet reddet; yok → mesaj", async () => {
    as(mod)
    const camp = await mkCamp(campIds, "ac3")
    const r = await mkReview(camp.id, member.id, 4)
    await mkReport(admin.id, "REVIEW", r.id)
    expect(await dismissReportsAction(initialActionState, fd({ targetType: "REVIEW", targetId: r.id }))).toMatchObject({ ok: true })
    expect(await dismissReportsAction(initialActionState, fd({ targetType: "REVIEW", targetId: r.id }))).toMatchObject({ ok: false, message: expect.stringContaining("açık şikâyet kalmadı") })
  })

  it("uyar/askıya al: moderatör üyeye evet, moderatöre hayır; uyarı kısa ise alan hatası", async () => {
    as(mod)
    expect(await warnUserAction(initialActionState, fd({ userId: member.id, message: "kısa" }))).toMatchObject({ ok: false, fieldErrors: { message: expect.any(Array) } })
    expect(await warnUserAction(initialActionState, fd({ userId: member.id, message: "Lütfen kurallara uy, aksi halde askıya alınırsın." }))).toMatchObject({ ok: true })
    expect(await suspendUserAction(initialActionState, fd({ userId: mod2.id, duration: "1d", reason: "deneme gerekçesi" }))).toMatchObject({ ok: false, message: "Bu işlem için yetkin yok." })
    expect(await suspendUserAction(initialActionState, fd({ userId: member.id, duration: "1d", reason: "" }))).toMatchObject({ ok: false, fieldErrors: { reason: expect.any(Array) } })
    expect(await suspendUserAction(initialActionState, fd({ userId: member.id, duration: "1d", reason: "Kurallara aykırı davranış" }))).toMatchObject({ ok: true })
    expect(tagged.tags).toEqual(expect.arrayContaining([`user:${member.id}`, `user:name:${member.username}`]))
    expect((await prisma.user.findUniqueOrThrow({ where: { id: member.id } })).status).toBe("SUSPENDED")
    await prisma.user.update({ where: { id: member.id }, data: { status: "ACTIVE", suspendedUntil: null } })
    expect(await setUserRoleAction(initialActionState, fd({ userId: member.id, role: "MODERATOR" }))).toMatchObject({ ok: false, message: "Bu işlem için yetkin yok." })
  })

  it("rol: admin değiştirir; kendi rolünü değiştiremez", async () => {
    as(admin)
    expect(await setUserRoleAction(initialActionState, fd({ userId: member.id, role: "MODERATOR" }))).toMatchObject({ ok: true })
    expect(await setUserRoleAction(initialActionState, fd({ userId: admin.id, role: "MEMBER" }))).toMatchObject({ ok: false, message: "Bu işlem için yetkin yok." })
    await prisma.user.update({ where: { id: member.id }, data: { role: "MEMBER" } })
  })
})

describe("fotoğraf eylemleri", () => {
  it("reddet gerekçe ister; toplu üst sınır 50; onay çalışır", async () => {
    as(mod)
    const camp = await mkCamp(campIds, "ac4")
    const p = await prisma.photo.create({ data: { uploaderId: member.id, source: "USER", campsiteId: camp.id, storageKey: `test/none-${camp.id}`, width: 1, height: 1, variants: {}, status: "PENDING" } })
    expect(await rejectPhotosAction(initialActionState, fd({ ids: [p.id] }))).toMatchObject({ ok: false, fieldErrors: { reason: expect.any(Array) } })
    const many = Array.from({ length: 51 }, (_, i) => `cm0abcdefghij12345678${String(i).padStart(4, "0")}`)
    expect(await approvePhotosAction(initialActionState, fd({ ids: many }))).toMatchObject({ ok: false, fieldErrors: { ids: expect.any(Array) } })
    expect(await approvePhotosAction(initialActionState, fd({ ids: [p.id] }))).toMatchObject({ ok: true, message: expect.stringContaining("1 fotoğraf onaylandı") })
    expect(tagged.tags).toContain(`campsite:${camp.slug}`)
    expect(await approvePhotosAction(initialActionState, fd({ ids: [p.id] }))).toMatchObject({ ok: false })
  })
})

describe("hız sınırı", () => {
  it("admin:action tükenince eylem reddedilir ve veri değişmez", async () => {
    const m = await mkUser(userIds, "rl", { role: "MODERATOR" })
    as(m)
    await enforceRateLimit("admin:action", m.id, { points: 300 })
    const camp = await mkCamp(campIds, "ac5")
    const r = await mkReview(camp.id, member.id, 4)
    const res = await moderateContentAction(initialActionState, fd({ targetType: "REVIEW", targetId: r.id, op: "hide" }))
    expect(res).toMatchObject({ ok: false, message: expect.stringContaining("Çok fazla") })
    expect((await prisma.review.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("PUBLISHED")
  })
})
