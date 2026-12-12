/**
 * Entegrasyon testi: dev DB (docker compose up -d) + Mailpit gerekir.
 * register -> Mailpit'te doğrulama e-postası -> verify -> login; şifre sıfırlama; rate limit.
 * Next istek bağlamı yok: next-auth `signIn` mock'lanır, `redirect` NEXT_REDIRECT fırlatır.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

vi.mock("@/auth", async () => {
  // Gerçek Auth.js yerine: authorize() ile aynı attemptLogin mantığı; hata durumunda signIn(redirect:false)
  // gibi `?error=CredentialsSignin&code=...` içeren URL döner.
  const { attemptLogin } = await import("@/lib/services/auth")
  const codes = { rate: "rate_limited", invalid: "invalid_credentials", unverified: "unverified", suspended: "suspended", deleted: "invalid_credentials" } as const
  return {
    signIn: vi.fn(async (_provider: string, o: { email: string; password: string }) => {
      const r = await attemptLogin(o.email, o.password, "unknown")
      return r.ok ? "http://localhost:3100/" : `http://localhost:3100/giris?error=CredentialsSignin&code=${codes[r.reason]}`
    }),
    signOut: vi.fn(async () => undefined),
    unstable_update: vi.fn(async () => null),
    auth: vi.fn(async () => null),
  }
})

/** Sahte tarayıcı çerezleri: her test "tarayıcı" değiştirebilir. */
const jar = vi.hoisted(() => ({ current: new Map<string, string>() }))
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (n: string) => (jar.current.has(n) ? { name: n, value: jar.current.get(n)! } : undefined),
    set: (n: string, v: string) => void jar.current.set(n, v),
    delete: (n: string) => void jar.current.delete(n),
  }),
}))

import { auth, signIn, unstable_update } from "@/auth"
import { prisma } from "@/lib/db"
import {
  loginAction,
  registerAction,
  requestPasswordResetAction,
  resendVerificationAction,
  resetPasswordAction,
  verifyEmailAction,
} from "@/lib/actions/auth"
import { acceptConsentsAction } from "@/lib/actions/auth"
import { initialActionState, type ActionState } from "@/lib/actions/types"
import { CONSENT_VERSIONS } from "@/lib/services/consent"
import { hashToken } from "@/lib/services/email-tokens"
import { LOGO_CID } from "@/lib/mail/logo"

const MAILPIT = process.env.MAILPIT_API ?? `http://localhost:${process.env.MAILPIT_UI_PORT ?? "8035"}`
const run = Date.now().toString(36)
const email = `it-${run}@test.campinly.local`
const username = `it_${run}`.slice(0, 20)
const PASSWORD = "Sup3r-Gizli-Parola!"
const NEW_PASSWORD = "Yeni-Parola-2026!!"

function fd(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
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

/** Beklenen sayıda eşleşen e-posta gelene dek bekler; EN YENİSİNİ döndürür (Mailpit yeniden eskiye sıralar). */
async function mailTo(address: string, subjectPart: string, expectedCount = 1, timeoutMs = 10000): Promise<{ text: string; subject: string; html: string }> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`)
    const body = (await res.json()) as { messages?: { ID: string; Subject: string }[] }
    const hits = body.messages?.filter((m) => m.Subject.includes(subjectPart)) ?? []
    if (hits.length >= expectedCount) {
      const full = (await (await fetch(`${MAILPIT}/api/v1/message/${hits[0].ID}`)).json()) as { Text: string; HTML: string; Subject: string }
      return { text: full.Text, html: full.HTML, subject: full.Subject }
    }
    await new Promise((r) => setTimeout(r, 300))
  }
  throw new Error(`Mailpit'te e-posta gelmedi: ${address} / ${subjectPart} (x${expectedCount})`)
}

function tokenFrom(text: string, path: string): string {
  const m = text.match(new RegExp(`${path}\\?token=([A-Za-z0-9_-]+)`))
  if (!m) throw new Error(`Jeton bulunamadı: ${text}`)
  return m[1]
}

function codeFrom(mail: { subject: string; text: string }): string {
  const m = mail.text.match(/^(\d{6})$/m)
  if (!m || !mail.subject.startsWith(m[1])) throw new Error(`Kod bulunamadı: ${mail.subject}`)
  return m[1]
}
const enter = (code: string) => verifyEmailAction(initialActionState, fd({ code }))
const wrong = (code: string) => (code === "000000" ? "000001" : "000000")
const expireCodes = (address: string) => prisma.emailToken.updateMany({ where: { user: { email: address }, type: "VERIFY_EMAIL" }, data: { expiresAt: new Date(Date.now() - 1000) } })

beforeAll(async () => {
  await prisma.$executeRaw`DELETE FROM rate_limit WHERE key LIKE 'auth:%'`
})

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { endsWith: "@test.campinly.local" } } })
  await prisma.$executeRaw`DELETE FROM rate_limit WHERE key LIKE 'auth:%'`
  await prisma.$disconnect()
})

describe("kayıt -> doğrulama -> giriş", () => {
  let code = ""

  it("geçersiz formda Türkçe alan hataları döner", async () => {
    const res = await registerAction(
      initialActionState,
      fd({ email: "gecersiz", username: "A", password: "kisa", passwordConfirm: "farkli" }),
    )
    expect(res.ok).toBe(false)
    expect(res.fieldErrors?.email?.[0]).toBe("Geçerli bir e-posta adresi girin.")
    expect(res.fieldErrors?.username?.[0]).toContain("en az 3")
    expect(res.fieldErrors?.password?.[0]).toContain("en az 10")
    expect(res.fieldErrors?.passwordConfirm?.[0]).toBe("Şifreler eşleşmiyor.")
    expect(res.fieldErrors?.kvkkAccepted?.[0]).toBeTruthy()
    expect(res.fieldErrors?.abroadConsent?.[0]).toBeTruthy()
    expect(res.values).toEqual({ email: "gecersiz", username: "A", kvkkAccepted: "", abroadConsent: "", marketingConsent: "" })
    expect(JSON.stringify(res)).not.toContain("kisa")
  })

  it("kayıt başarılı; kullanıcı doğrulanmamış, rızalar sürümlü kaydedilir", async () => {
    const res = await registerAction(
      initialActionState,
      fd({ email: email.toUpperCase(), username, password: PASSWORD, passwordConfirm: PASSWORD, kvkkAccepted: "on", abroadConsent: "on", marketingConsent: "on" }),
    )
    expect(res.ok).toBe(true)
    expect(res.message).toContain("doğrulama")

    const user = await prisma.user.findUniqueOrThrow({ where: { email } })
    expect(user.emailVerified).toBeNull()
    // Şifre doğrulamaya kadar kullanıcıya yazılmaz; doğrulama token'ında bekler (H2)
    expect(user.passwordHash).toBeNull()
    expect(user.role).toBe("MEMBER")
    const consents = await prisma.consentRecord.findMany({ where: { userId: user.id } })
    expect(consents.map((c) => c.type).sort()).toEqual(["ACIK_RIZA_YURTDISI", "KVKK_AYDINLATMA", "PAZARLAMA"])
    expect(consents.every((c) => c.version === CONSENT_VERSIONS[c.type])).toBe(true)
  })

  it("6 haneli kod e-postayla gelir, 5 dakika geçerlidir, DB'de düz ya da tuzsuz durmaz; logo gömülüdür", async () => {
    const mail = await mailTo(email, "doğrulama kodun")
    code = codeFrom(mail)
    expect(mail.html).toContain(code)
    expect(mail.html).toContain(`cid:${LOGO_CID}`)
    const row = await prisma.emailToken.findFirstOrThrow({ where: { type: "VERIFY_EMAIL", user: { email } } })
    expect(row.tokenHash).not.toContain(code)
    expect(row.tokenHash).not.toBe(hashToken(code))
    const ttl = row.expiresAt.getTime() - Date.now()
    expect(ttl).toBeGreaterThan(4 * 60_000)
    expect(ttl).toBeLessThanOrEqual(5 * 60_000)
    expect([...jar.current.values()]).toEqual([row.id])
  })

  it("aynı e-postayla tekrar kayıt: genel yanıt, ikinci kullanıcı yok", async () => {
    const res = await registerAction(
      initialActionState,
      fd({ email, username: "baska_ad", password: PASSWORD, passwordConfirm: PASSWORD, kvkkAccepted: "on", abroadConsent: "on" }),
    )
    expect(res.ok).toBe(true)
    expect(await prisma.user.count({ where: { email } })).toBe(1)
    expect(await prisma.user.count({ where: { username: "baska_ad" } })).toBe(0)
    code = codeFrom(await mailTo(email, "doğrulama kodun", 2))
  })

  it("doğrulanmamış hesap giriş yapamaz (unverified işareti)", async () => {
    vi.mocked(signIn).mockClear()
    const res: ActionState = await loginAction(initialActionState, fd({ email, password: PASSWORD }))
    expect(res.ok).toBe(false)
    expect(res.values?.unverified).toBe("1")
    expect(res.message).toContain("doğrulaman")
  })

  it("çerez yoksa kod kabul edilmez; giriş denemesi denemeyi bu tarayıcıya yeniden bağlar", async () => {
    jar.current = new Map()
    expect((await enter(code)).ok).toBe(false)
    expect((await resendVerificationAction()).ok).toBe(false)
    const res = await loginAction(initialActionState, fd({ email, password: PASSWORD }))
    expect(res.values?.unverified).toBe("1")
    expect(jar.current.size).toBe(1)
  })

  it("süresi dolmuş kod reddedilir; yeni kod istenince eskisi geçmez", async () => {
    await expireCodes(email)
    expect((await enter(code)).ok).toBe(false)
    expect((await resendVerificationAction()).ok).toBe(true)
    const fresh = codeFrom(await mailTo(email, "doğrulama kodun", 3))
    if (fresh !== code) expect((await enter(code)).ok).toBe(false)
    code = fresh
  })

  it("eksik kod alan hatası verir; 5 denemeden sonra doğru kod da kabul edilmez, yeni kod açar", async () => {
    expect((await enter("12")).fieldErrors?.code?.[0]).toContain("6 haneli")
    let last: ActionState = {}
    for (let i = 0; i < 6; i++) last = await enter(wrong(code))
    expect(last.message).toContain("çok fazla deneme")
    expect((await enter(code)).ok).toBe(false)
    expect((await resendVerificationAction()).ok).toBe(true)
    code = codeFrom(await mailTo(email, "doğrulama kodun", 4))
  })

  it("doğrulama başarılı (boşluklu yapıştırma dahil), tek kullanımlık", async () => {
    const before = new Map(jar.current)
    const ok = await enter(`${code.slice(0, 3)} ${code.slice(3)}`)
    expect(ok.ok).toBe(true)
    const user = await prisma.user.findUniqueOrThrow({ where: { email } })
    expect(user.emailVerified).not.toBeNull()
    expect(user.passwordHash).toMatch(/^\$argon2id\$/)
    expect(jar.current.size).toBe(0)
    jar.current = before
    expect((await enter(code)).ok).toBe(false)
  })

  it("doğrulanmış adresle kayıt: yanıt ve çerez aynı görünür, kod gitmez", async () => {
    await prisma.$executeRaw`DELETE FROM rate_limit WHERE key LIKE 'auth:%'`
    jar.current = new Map()
    const res = await registerAction(
      initialActionState,
      fd({ email, username: `yn_${run}`.slice(0, 20), password: PASSWORD, passwordConfirm: PASSWORD, kvkkAccepted: "on", abroadConsent: "on" }),
    )
    expect(res.ok).toBe(true)
    expect([...jar.current.values()][0]).toMatch(/^[\w-]{32}$/)
    expect((await resendVerificationAction()).ok).toBe(true)
    expect((await enter("123456")).ok).toBe(false)
    expect(await prisma.emailToken.count({ where: { user: { email }, type: "VERIFY_EMAIL" } })).toBe(0)
  })

  it("yanlış şifre genel hata verir; doğru şifre yönlendirir", async () => {
    const bad = await loginAction(initialActionState, fd({ email, password: "yanlis-parola-123" }))
    expect(bad.ok).toBe(false)
    expect(bad.message).toBe("E-posta veya şifre hatalı.")
    const unknown = await loginAction(initialActionState, fd({ email: `yok-${run}@test.campinly.local`, password: "yanlis-parola-123" }))
    expect(unknown.message).toBe(bad.message)

    vi.mocked(signIn).mockClear()
    const target = await expectRedirect(loginAction(initialActionState, fd({ email, password: PASSWORD, callbackUrl: "/hesap?x=1" })))
    expect(target).toBe("/hesap?x=1")
    expect(signIn).toHaveBeenCalledWith("credentials", expect.objectContaining({ email, redirect: false }))
    expect(signIn).toHaveBeenCalledTimes(1) // attemptLogin tek kez (çift doğrulama yok)
  })

  it("callbackUrl dış adrese yönlendirmez (open redirect)", async () => {
    for (const evil of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)"]) {
      const target = await expectRedirect(loginAction(initialActionState, fd({ email, password: PASSWORD, callbackUrl: evil })))
      expect(target).toBe("/")
    }
  })

  it("askıdaki kullanıcı giriş yapamaz; süresi dolmuş askı yapar", async () => {
    await prisma.user.update({ where: { email }, data: { status: "SUSPENDED", suspendedUntil: new Date(Date.now() + 86400_000) } })
    vi.mocked(signIn).mockClear()
    const res = await loginAction(initialActionState, fd({ email, password: PASSWORD }))
    expect(res.ok).toBe(false)
    expect(res.message).toContain("askıya alındı")

    await prisma.user.update({ where: { email }, data: { suspendedUntil: new Date(Date.now() - 1000) } })
    expect(await expectRedirect(loginAction(initialActionState, fd({ email, password: PASSWORD })))).toBe("/")

    await prisma.user.update({ where: { email }, data: { status: "DELETED" } })
    const deleted = await loginAction(initialActionState, fd({ email, password: PASSWORD }))
    expect(deleted.ok).toBe(false)
    expect(deleted.message).toBe("E-posta veya şifre hatalı.")
    await prisma.user.update({ where: { email }, data: { status: "ACTIVE", suspendedUntil: null } })
  })
})

describe("şifre sıfırlama", () => {
  it("bilinmeyen e-posta ile aynı genel mesaj", async () => {
    const a = await requestPasswordResetAction(initialActionState, fd({ email }))
    const b = await requestPasswordResetAction(initialActionState, fd({ email: `yok2-${run}@test.campinly.local` }))
    expect(a.ok).toBe(true)
    expect(a.message).toBe(b.message)
  })

  it("sıfırla: jeton 1 saat, tek kullanım, eski şifre geçersiz, oturumlar düşer", async () => {
    const mail = await mailTo(email, "şifre sıfırlama")
    const token = tokenFrom(mail.text, "/sifre-sifirla")
    const row = await prisma.emailToken.findFirstOrThrow({ where: { type: "RESET_PASSWORD", user: { email } } })
    const ttl = row.expiresAt.getTime() - Date.now()
    expect(ttl).toBeGreaterThan(59 * 60_000)
    expect(ttl).toBeLessThanOrEqual(60 * 60_000)

    const mismatch = await resetPasswordAction(initialActionState, fd({ token, password: NEW_PASSWORD, passwordConfirm: "baska-bir-sey-123" }))
    expect(mismatch.fieldErrors?.passwordConfirm?.[0]).toBe("Şifreler eşleşmiyor.")

    const target = await expectRedirect(resetPasswordAction(initialActionState, fd({ token, password: NEW_PASSWORD, passwordConfirm: NEW_PASSWORD })))
    expect(target).toBe("/giris?sifirlandi=1")
    const user = await prisma.user.findUniqueOrThrow({ where: { email } })
    expect(user.sessionsValidAfter).not.toBeNull()

    const reuse = await resetPasswordAction(initialActionState, fd({ token, password: NEW_PASSWORD, passwordConfirm: NEW_PASSWORD }))
    expect(reuse.ok).toBe(false)

    const oldPw = await loginAction(initialActionState, fd({ email, password: PASSWORD }))
    expect(oldPw.ok).toBe(false)
    expect(await expectRedirect(loginAction(initialActionState, fd({ email, password: NEW_PASSWORD })))).toBe("/")
  })

  it("süresi dolmuş sıfırlama jetonu reddedilir", async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email } })
    const { createResetToken } = await import("@/lib/services/email-tokens")
    const raw = await createResetToken(user.id)
    await prisma.emailToken.updateMany({ where: { tokenHash: hashToken(raw) }, data: { expiresAt: new Date(Date.now() - 1000) } })
    const res = await resetPasswordAction(initialActionState, fd({ token: raw, password: "Baska-Parola-2026!", passwordConfirm: "Baska-Parola-2026!" }))
    expect(res.ok).toBe(false)
  })
})

describe("rate limit", () => {
  it("art arda başarısız girişler kilitler (doğru şifre bile)", async () => {
    await prisma.$executeRaw`DELETE FROM rate_limit WHERE key LIKE 'auth:login:%'`
    let last: ActionState = {}
    for (let i = 0; i < 6; i++) {
      last = await loginAction(initialActionState, fd({ email, password: `yanlis-${i}-parola` }))
      expect(last.message).toBe("E-posta veya şifre hatalı.")
    }
    const blocked = await loginAction(initialActionState, fd({ email, password: NEW_PASSWORD }))
    expect(blocked.ok).toBe(false)
    expect(blocked.message).toContain("Çok fazla deneme")
  })

  it("kayıt e-posta başına saatte 3 deneme", async () => {
    await prisma.$executeRaw`DELETE FROM rate_limit WHERE key LIKE 'auth:register:%'`
    const target = `rl-${run}@test.campinly.local`
    const form = () => fd({ email: target, username: `rl_${run}`.slice(0, 20), password: PASSWORD, passwordConfirm: PASSWORD, kvkkAccepted: "on", abroadConsent: "on" })
    for (let i = 0; i < 3; i++) expect((await registerAction(initialActionState, form())).ok).toBe(true)
    const res = await registerAction(initialActionState, form())
    expect(res.ok).toBe(false)
    expect(res.message).toContain("Çok fazla deneme")
  })
})

describe("KVKK rıza kapısı", () => {
  it("rıza yoksa hata; verilince kayıt oluşur, token yenilenir ve yönlendirir", async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email } })
    await prisma.consentRecord.deleteMany({ where: { userId: user.id } })
    vi.mocked(auth).mockResolvedValue({ user: { id: user.id } } as never)

    const bad = await acceptConsentsAction(initialActionState, fd({ kvkkAccepted: "on" }))
    expect(bad.ok).toBe(false)
    expect(bad.fieldErrors?.abroadConsent?.[0]).toBeTruthy()

    const target = await expectRedirect(
      acceptConsentsAction(initialActionState, fd({ kvkkAccepted: "on", abroadConsent: "on", callbackUrl: "https://evil.example" })),
    )
    expect(target).toBe("/")
    const rows = await prisma.consentRecord.findMany({ where: { userId: user.id } })
    expect(rows.map((r) => r.type).sort()).toEqual(["ACIK_RIZA_YURTDISI", "KVKK_AYDINLATMA"])
    expect(unstable_update).toHaveBeenCalled()

    const ok = await expectRedirect(
      acceptConsentsAction(initialActionState, fd({ kvkkAccepted: "on", abroadConsent: "on", callbackUrl: "/hesap" })),
    )
    expect(ok).toBe("/hesap")
  })
})

describe("öncü kayıt (pre-registration) saldırısı", () => {
  it("kod yalnızca kaydı yapan tarayıcıda geçer: saldırganın şifresi kurbanın eliyle onaylanamaz", async () => {
    const victim = `pre-${run}@test.campinly.local`
    const mk = (pw: string, u: string) => fd({ email: victim, username: u, password: pw, passwordConfirm: pw, kvkkAccepted: "on", abroadConsent: "on" })
    const attacker = new Map<string, string>()
    const owner = new Map<string, string>()
    await prisma.$executeRaw`DELETE FROM rate_limit WHERE key LIKE 'auth:%'`

    jar.current = attacker
    expect((await registerAction(initialActionState, mk("Saldirgan-Parola-1!", `pa_${run}`.slice(0, 20)))).ok).toBe(true)
    codeFrom(await mailTo(victim, "doğrulama kodun", 1))
    expect((await prisma.user.findUniqueOrThrow({ where: { email: victim } })).passwordHash).toBeNull()
    const early = await loginAction(initialActionState, fd({ email: victim, password: "Saldirgan-Parola-1!" }))
    expect(early.ok).toBe(false)
    expect(early.values?.unverified).toBe("1")

    jar.current = owner
    expect((await registerAction(initialActionState, mk("Kurban-Parola-2026!", `pv_${run}`.slice(0, 20)))).ok).toBe(true)
    const ownerCode = codeFrom(await mailTo(victim, "doğrulama kodun", 2))

    // Saldırgan sonradan yeniden dener: en yeni e-posta artık onun kodu
    jar.current = attacker
    expect((await registerAction(initialActionState, mk("Saldirgan-Parola-3!", `pb_${run}`.slice(0, 20)))).ok).toBe(true)
    const attackerCode = codeFrom(await mailTo(victim, "doğrulama kodun", 3))

    // Kurban kendi tarayıcısında saldırganın kodunu girse bile saldırganın şifresi onaylanmaz
    jar.current = owner
    if (attackerCode !== ownerCode) {
      expect((await enter(attackerCode)).ok).toBe(false)
      expect((await prisma.user.findUniqueOrThrow({ where: { email: victim } })).emailVerified).toBeNull()
    }
    expect((await enter(ownerCode)).ok).toBe(true)
    jar.current = attacker
    expect((await enter(attackerCode)).ok).toBe(false)

    const bad = await loginAction(initialActionState, fd({ email: victim, password: "Saldirgan-Parola-3!" }))
    expect(bad.message).toBe("E-posta veya şifre hatalı.")
    expect(await expectRedirect(loginAction(initialActionState, fd({ email: victim, password: "Kurban-Parola-2026!" })))).toBe("/")
    expect((await prisma.user.findUniqueOrThrow({ where: { email: victim } })).sessionsValidAfter).not.toBeNull()
  })
})
