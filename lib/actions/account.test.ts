/** Entegrasyon testi: dev DB + MinIO gerekir. Oturum/Auth.js sahte; eylem ve route mantığı gerçek. */
import sharp from "sharp"
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({ live: null as null | { user: Record<string, unknown>; authAt: number } }))
vi.mock("@/lib/auth/live-user", () => ({ getLiveAccountUser: async () => state.live }))
vi.mock("@/auth", () => ({ signIn: vi.fn(), signOut: vi.fn(async () => undefined), unstable_update: vi.fn(async () => null), auth: vi.fn(async () => null) }))
vi.mock("next/cache", async (orig) => ({ ...(await orig<typeof import("next/cache")>()), updateTag: vi.fn(), revalidateTag: vi.fn() }))
vi.mock("@/lib/mail", async (orig) => ({ ...(await orig<typeof import("@/lib/mail")>()), sendMailSafe: async () => true }))

import { POST as avatarPost } from "@/app/api/account/avatar/route"
import { hashPassword } from "@/lib/auth/password"
import { prisma } from "@/lib/db"
import { enforceRateLimit, peekRateLimit } from "@/lib/rate-limit"
import { deleteAccountAction } from "./account"
import { initialActionState } from "./types"

const run = Date.now().toString(36)
const PASSWORD = "Eski-Parola-2026!"
const ids: string[] = []

async function mk(key: string, data: Record<string, unknown> = {}) {
  const u = await prisma.user.create({ data: { email: `act-${run}-${key}@test.local`, username: `ax${run}${key}`.slice(0, 20), displayName: key, emailVerified: new Date(), ...data } })
  ids.push(u.id)
  return u
}
function login(u: { id: string }, authAt = Date.now()) {
  state.live = { user: { id: u.id, role: "MEMBER", status: "ACTIVE", emailVerified: true, needsConsent: false }, authAt }
}
function fd(o: Record<string, string>) {
  const f = new FormData()
  for (const [k, v] of Object.entries(o)) f.set(k, v)
  return f
}
async function expectRedirect(p: Promise<unknown>): Promise<string> {
  try {
    await p
  } catch (e) {
    const digest = (e as { digest?: string }).digest ?? ""
    if (digest.startsWith("NEXT_REDIRECT")) return digest.split(";")[2]
    throw e
  }
  throw new Error("redirect bekleniyordu")
}

beforeEach(() => {
  state.live = null
})
afterAll(async () => {
  await prisma.auditLog.deleteMany({ where: { targetId: { in: ids } } })
  await prisma.user.deleteMany({ where: { id: { in: ids } } })
  await prisma.$disconnect()
})

describe("deleteAccountAction", () => {
  it("oturum yoksa reddeder", async () => {
    expect(await deleteAccountAction(initialActionState, fd({ confirmUsername: "x", contentMode: "anonymize" }))).toMatchObject({ message: "Giriş yapmalısın." })
  })

  it("H1: şifresiz hesap, 10 dakikadan eski girişle silinemez; reauth işareti döner, hesap ve hız sınırı etkilenmez", async () => {
    const u = await mk("g1")
    login(u, Date.now() - 11 * 60_000)
    const r = await deleteAccountAction(initialActionState, fd({ confirmUsername: u.username, contentMode: "anonymize" }))
    expect(r.ok).toBe(false)
    expect(r.values?.reauth).toBe("1")
    expect(r.message).toMatch(/Google ile yeniden giriş/)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).status).toBe("ACTIVE")
    expect((await peekRateLimit("account:delete", u.id))).toMatchObject({ ok: true, remaining: 3 })
  })

  it("H1: şifresiz hesap, yakın girişle silinir, oturum kapanır ve ana sayfaya yönlenir", async () => {
    const u = await mk("g2")
    login(u, Date.now() - 2 * 60_000)
    const to = await expectRedirect(deleteAccountAction(initialActionState, fd({ confirmUsername: `@${u.username.toUpperCase()}`, contentMode: "delete" })))
    expect(to).toBe("/?hesap-silindi=1")
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).status).toBe("DELETED")
    const { signOut } = await import("@/auth")
    expect(signOut).toHaveBeenCalled()
  })

  it("şifreli hesap: şifre zorunlu ve doğru olmalı (giriş yaşı önemsiz)", async () => {
    const u = await mk("p1", { passwordHash: await hashPassword(PASSWORD) })
    login(u, Date.now() - 5 * 3600_000)
    const base = { confirmUsername: u.username, contentMode: "anonymize" }
    expect((await deleteAccountAction(initialActionState, fd(base))).fieldErrors?.password).toBeTruthy()
    expect((await deleteAccountAction(initialActionState, fd({ ...base, password: "yanlis-parola-123" }))).fieldErrors?.password).toEqual(["Şifre hatalı."])
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).status).toBe("ACTIVE")
    await expectRedirect(deleteAccountAction(initialActionState, fd({ ...base, password: PASSWORD })))
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).status).toBe("DELETED")
  })

  it("L3: yanlış kullanıcı adı hız sınırını tüketmez; eşleşen denemeler tüketir (3/saat)", async () => {
    const u = await mk("p2", { passwordHash: await hashPassword(PASSWORD) })
    login(u)
    for (let i = 0; i < 5; i++) {
      expect((await deleteAccountAction(initialActionState, fd({ confirmUsername: "baskasi", contentMode: "delete", password: PASSWORD }))).fieldErrors?.confirmUsername).toBeTruthy()
    }
    expect(await peekRateLimit("account:delete", u.id)).toMatchObject({ ok: true, remaining: 3 })
    for (let i = 0; i < 3; i++) await deleteAccountAction(initialActionState, fd({ confirmUsername: u.username, contentMode: "delete", password: "yanlis-parola-123" }))
    const r = await deleteAccountAction(initialActionState, fd({ confirmUsername: u.username, contentMode: "delete", password: PASSWORD }))
    expect(r.message).toMatch(/Çok fazla deneme/)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).status).toBe("ACTIVE")
  })

  it("H2: yönetici silinince rol MEMBER olur (başka aktif yönetici varken)", async () => {
    const other = await prisma.user.count({ where: { role: "ADMIN", status: "ACTIVE" } })
    const a = await mk("ad1", { role: "ADMIN" })
    login(a)
    if (other === 0) {
      expect((await deleteAccountAction(initialActionState, fd({ confirmUsername: a.username, contentMode: "anonymize" }))).message).toMatch(/Tek aktif yönetici/)
      return
    }
    await expectRedirect(deleteAccountAction(initialActionState, fd({ confirmUsername: a.username, contentMode: "anonymize" })))
    expect(await prisma.user.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({ status: "DELETED", role: "MEMBER" })
  })
})

describe("POST /api/account/avatar (M1)", () => {
  const png = () => sharp({ create: { width: 64, height: 64, channels: 3, background: "#080" } }).png().toBuffer()
  async function req(headers: Record<string, string>, body: BodyInit) {
    return new Request("http://localhost:3100/api/account/avatar", { method: "POST", headers, body })
  }
  async function multipart(buf: Buffer) {
    const form = new FormData()
    form.set("file", new File([new Uint8Array(buf)], "a.png", { type: "image/png" }))
    const r = new Request("http://localhost/x", { method: "POST", body: form })
    return { body: Buffer.from(await r.arrayBuffer()), type: r.headers.get("content-type")! }
  }

  it("oturumsuz 401; Content-Length yoksa 411; büyük bildirim 413", async () => {
    const m = await multipart(await png())
    expect((await avatarPost(await req({ "content-type": m.type, "content-length": String(m.body.length) }, new Uint8Array(m.body)))).status).toBe(401)
    const u = await mk("av1")
    login(u)
    const noLen = await avatarPost(await req({ "content-type": m.type }, new Uint8Array(m.body)))
    expect(noLen.status).toBe(411)
    const big = await avatarPost(await req({ "content-type": m.type, "content-length": String(6 * 1024 * 1024) }, new Uint8Array(m.body)))
    expect(big.status).toBe(413)
  })

  it("başlık küçük gösterip gerçekte büyük gövde gönderirse akışta 413", async () => {
    const u = await mk("av2")
    login(u)
    const m = await multipart(await png())
    const huge = new Uint8Array(6 * 1024 * 1024)
    const res = await avatarPost(await req({ "content-type": m.type, "content-length": "1000" }, huge))
    expect(res.status).toBe(413)
  })

  it("geçerli yükleme 201 ve avatarKey yazılır; geçersiz görsel 415", async () => {
    const u = await mk("av3")
    login(u)
    const m = await multipart(await png())
    const ok = await avatarPost(await req({ "content-type": m.type, "content-length": String(m.body.length) }, new Uint8Array(m.body)))
    expect(ok.status).toBe(201)
    const key = (await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).avatarKey
    expect(key).toMatch(new RegExp(`^avatars/${u.id}/`))
    const bad = await multipart(Buffer.from("bu bir görsel değil"))
    const res = await avatarPost(await req({ "content-type": bad.type, "content-length": String(bad.body.length) }, new Uint8Array(bad.body)))
    expect(res.status).toBe(415)
    const { removeAvatar } = await import("@/lib/services/avatar")
    await removeAvatar(u.id)
    void enforceRateLimit
  })
})
