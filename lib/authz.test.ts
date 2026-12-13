import { describe, expect, it } from "vitest"
import { ACTIONS, assertCan, can, deniedMessage, ForbiddenError, isSuspended, type Action, type AuthzUser } from "./authz"

const mk = (over: Partial<AuthzUser> = {}): AuthzUser => ({
  id: "u1",
  role: "MEMBER",
  status: "ACTIVE",
  emailVerified: true,
  ...over,
})
const member = mk()
const mod = mk({ id: "m1", role: "MODERATOR" })
const admin = mk({ id: "a1", role: "ADMIN" })
const suspended = mk({ id: "s1", status: "SUSPENDED" })
const unverified = mk({ id: "x1", emailVerified: false })

const MEMBER_LEVEL: Action[] = [
  "review.create", "review.reply", "review.vote", "forum.topic.create", "forum.post.create",
  "forum.like", "favorite.manage", "stay.mark", "photo.upload", "campsite.suggest",
]
const MOD_LEVEL: Action[] = [
  "admin.access", "content.hide", "content.delete", "topic.lock", "topic.pin", "suggestion.review", "campsite.edit", "report.handle",
]
const ADMIN_ONLY: Action[] = ["campsite.merge", "osm.import", "google.match", "role.assign", "user.delete", "stats.view", "audit.view", "site.content.edit"]

describe("can(): ziyaretçi", () => {
  it("yalnızca okuyabilir", () => {
    for (const a of ACTIONS) expect(can(null, a)).toBe(a === "content.read")
    expect(can(undefined, "content.read")).toBe(true)
  })
})

describe("can(): doğrulanmış üye", () => {
  it("üye düzeyi eylemler serbest", () => {
    for (const a of MEMBER_LEVEL) expect(can(member, a), a).toBe(true)
    expect(can(member, "report.create")).toBe(true)
    expect(can(member, "account.manage")).toBe(true)
  })
  it("moderatör/admin eylemleri yasak", () => {
    for (const a of [...MOD_LEVEL, ...ADMIN_ONLY]) expect(can(member, a), a).toBe(false)
    expect(can(member, "user.suspend", { targetUser: { id: "z", role: "MEMBER" } })).toBe(false)
  })
  it("yalnızca kendi içeriğini düzenler/siler", () => {
    for (const a of ["review.edit", "review.delete", "forum.post.edit", "forum.post.delete", "photo.delete"] as const) {
      expect(can(member, a, { ownerId: "u1" }), a).toBe(true)
      expect(can(member, a, { ownerId: "other" }), a).toBe(false)
      expect(can(member, a), a).toBe(false)
    }
  })
  it("kilitli konuya yanıt yazamaz", () => {
    expect(can(member, "forum.post.create", { topicLocked: true })).toBe(false)
    expect(can(mod, "forum.post.create", { topicLocked: true })).toBe(true)
    expect(can(member, "forum.post.create", { topicLocked: false })).toBe(true)
  })
})

describe("can(): doğrulanmamış üye", () => {
  it("okuma + hesap ayarları dışında hiçbir şey (şikâyet dahil)", () => {
    for (const a of [...MEMBER_LEVEL, ...MOD_LEVEL, ...ADMIN_ONLY]) expect(can(unverified, a), a).toBe(false)
    expect(can(unverified, "report.create")).toBe(false)
    expect(can(unverified, "content.read")).toBe(true)
    expect(can(unverified, "account.manage")).toBe(true)
  })
})

describe("can(): askıdaki üye", () => {
  it("yalnızca okuma, şikâyet ve hesap ayarları", () => {
    for (const a of [...MEMBER_LEVEL, ...MOD_LEVEL, ...ADMIN_ONLY]) expect(can(suspended, a), a).toBe(false)
    expect(can(suspended, "review.edit", { ownerId: "s1" })).toBe(false)
    expect(can(suspended, "report.create")).toBe(true)
    expect(can(suspended, "content.read")).toBe(true)
    expect(can(suspended, "account.manage")).toBe(true)
  })
  it("askı süresi dolmuşsa yetkiler döner", () => {
    const past = mk({ status: "SUSPENDED", suspendedUntil: new Date(Date.now() - 1000) })
    const future = mk({ status: "SUSPENDED", suspendedUntil: new Date(Date.now() + 60_000) })
    expect(isSuspended(past)).toBe(false)
    expect(can(past, "review.create")).toBe(true)
    expect(can(future, "review.create")).toBe(false)
  })
  it("askıdaki moderatör moderasyon yapamaz", () => {
    const sm = mk({ role: "MODERATOR", status: "SUSPENDED" })
    expect(can(sm, "content.hide")).toBe(false)
  })
})

describe("can(): rıza kapısı (needsConsent)", () => {
  it("yalnızca okuma ve hesap ayarları açık", () => {
    for (const u of [mk({ needsConsent: true }), mk({ id: "m1", role: "MODERATOR", needsConsent: true }), mk({ id: "a1", role: "ADMIN", needsConsent: true })]) {
      for (const a of ACTIONS) expect(can(u, a, { ownerId: u.id }), a).toBe(a === "content.read" || a === "account.manage")
    }
  })
  it("rıza verilince normale döner", () => {
    expect(can(mk({ needsConsent: false }), "review.create")).toBe(true)
  })
})

describe("can(): silinmiş hesap", () => {
  it("hiçbir şey yapamaz", () => {
    const d = mk({ status: "DELETED" })
    expect(can(d, "report.create")).toBe(false)
    expect(can(d, "account.manage")).toBe(false)
  })
})

describe("can(): moderatör", () => {
  it("üye + moderatör eylemleri, admin eylemleri değil", () => {
    for (const a of [...MEMBER_LEVEL, ...MOD_LEVEL]) expect(can(mod, a), a).toBe(true)
    for (const a of ADMIN_ONLY) expect(can(mod, a), a).toBe(false)
  })
  it("başkasının içeriğini siler ama DÜZENLEYEMEZ (düzenleme yalnızca sahibine)", () => {
    expect(can(mod, "review.delete", { ownerId: "other" })).toBe(true)
    expect(can(mod, "forum.post.delete", { ownerId: "other" })).toBe(true)
    expect(can(mod, "review.edit", { ownerId: "other" })).toBe(false)
    expect(can(mod, "forum.post.edit", { ownerId: "other" })).toBe(false)
    expect(can(mod, "review.edit", { ownerId: "m1" })).toBe(true)
    expect(can(admin, "forum.post.edit", { ownerId: "other" })).toBe(false)
  })
  it("yalnızca üyeleri askıya alır/uyarır; moderatör/admin'i ve kendini değil", () => {
    for (const a of ["user.suspend", "user.warn"] as const) {
      expect(can(mod, a, { targetUser: { id: "u9", role: "MEMBER" } })).toBe(true)
      expect(can(mod, a, { targetUser: { id: "m2", role: "MODERATOR" } })).toBe(false)
      expect(can(mod, a, { targetUser: { id: "a9", role: "ADMIN" } })).toBe(false)
      expect(can(mod, a, { targetUser: { id: "m1", role: "MEMBER" } })).toBe(false)
      expect(can(mod, a)).toBe(false)
    }
  })
})

describe("can(): admin", () => {
  it("her eylem", () => {
    for (const a of ACTIONS) {
      if (a === "user.suspend" || a === "user.warn" || a === "role.assign") continue
      expect(can(admin, a, { ownerId: a.endsWith(".edit") && a !== "campsite.edit" ? "a1" : "x" }), a).toBe(true)
    }
  })
  it("moderatörü askıya alabilir, kendini alamaz", () => {
    expect(can(admin, "user.suspend", { targetUser: { id: "m1", role: "MODERATOR" } })).toBe(true)
    expect(can(admin, "user.suspend", { targetUser: { id: "a1", role: "ADMIN" } })).toBe(false)
  })
  it("rol atar ama kendi rolünü değiştiremez", () => {
    expect(can(admin, "role.assign", { targetUser: { id: "u1", role: "MEMBER" } })).toBe(true)
    expect(can(admin, "role.assign", { targetUser: { id: "a1", role: "ADMIN" } })).toBe(false)
  })
  it("üye siler ama kendini yönetimden silemez; moderatör silemez", () => {
    expect(can(admin, "user.delete", { targetUser: { id: "u1", role: "MEMBER" } })).toBe(true)
    expect(can(admin, "user.delete", { targetUser: { id: "a1", role: "ADMIN" } })).toBe(false)
    expect(can(mod, "user.delete", { targetUser: { id: "u1", role: "MEMBER" } })).toBe(false)
  })
})

describe("assertCan", () => {
  it("yetki yoksa ForbiddenError", () => {
    expect(() => assertCan(null, "review.create")).toThrow(ForbiddenError)
    expect(() => assertCan(member, "review.create")).not.toThrow()
  })
})

describe("deniedMessage", () => {
  it("reddin nedenini söyler: onay, askı, doğrulama, yetki", () => {
    expect(deniedMessage(mk({ needsConsent: true }))).toContain("onayını ver")
    expect(deniedMessage(mk({ status: "SUSPENDED", suspendedUntil: null }))).toContain("askıda")
    expect(deniedMessage(mk({ emailVerified: false }))).toContain("doğrulaman")
    expect(deniedMessage(mk())).toBe("Bu işlem için yetkin yok.")
  })
})
