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

beforeAll(async () => {
  await prisma.$executeRaw`DELETE FROM rate_limit WHERE key LIKE 'auth:%'`
})

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { endsWith: "@test.campinly.local" } } })
  await prisma.$executeRaw`DELETE FROM rate_limit WHERE key LIKE 'auth:%'`
  await prisma.$disconnect()
})

describe("kayıt -> doğrulama -> giriş", () => {
  let verifyToken = ""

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

  it("doğrulama e-postası Mailpit'e düşer; jeton DB'de yalnızca özet olarak durur", async () => {
    const mail = await mailTo(email, "doğrula")
    expect(mail.html).toContain("E-postamı doğrula")
    verifyToken = tokenFrom(mail.text, "/e-posta-dogrula")
    const row = await prisma.emailToken.findFirstOrThrow({ where: { type: "VERIFY_EMAIL", user: { email } } })
    expect(row.tokenHash).toBe(hashToken(verifyToken))
    expect(row.tokenHash).not.toBe(verifyToken)
    const ttl = row.expiresAt.getTime() - Date.now()
    expect(ttl).toBeGreaterThan(23.9 * 3600_000)
    expect(ttl).toBeLessThanOrEqual(24 * 3600_000)
  })

  it("aynı e-postayla tekrar kayıt: genel yanıt, ikinci kullanıcı yok", async () => {
    const res = await registerAction(
      initialActionState,
      fd({ email, username: "baska_ad", password: PASSWORD, passwordConfirm: PASSWORD, kvkkAccepted: "on", abroadConsent: "on" }),
    )
    expect(res.ok).toBe(true)
    expect(await prisma.user.count({ where: { email } })).toBe(1)
    expect(await prisma.user.count({ where: { username: "baska_ad" } })).toBe(0)
    // (doğrulanmamış hesap için yeni jeton üretildi; eskisi geçersiz)
    const mails = await mailTo(email, "doğrula", 2)
    verifyToken = tokenFrom(mails.text, "/e-posta-dogrula")
  })

  it("doğrulanmamış hesap giriş yapamaz (unverified işareti)", async () => {
    vi.mocked(signIn).mockClear()
    const res: ActionState = await loginAction(initialActionState, fd({ email, password: PASSWORD }))
    expect(res.ok).toBe(false)
    expect(res.values?.unverified).toBe("1")
    expect(res.message).toContain("doğrulaman")
  })

  it("yeniden gönderme: hesap olsa da olmasa da aynı mesaj", async () => {
    const a = await resendVerificationAction(initialActionState, fd({ email }))
    const b = await resendVerificationAction(initialActionState, fd({ email: `yok-${run}@test.campinly.local` }))
    expect(a.message).toBe(b.message)
    const mail = await mailTo(email, "doğrula", 3)
    verifyToken = tokenFrom(mail.text, "/e-posta-dogrula")
  })

  it("geçersiz jeton reddedilir", async () => {
    const res = await verifyEmailAction(initialActionState, fd({ token: "x".repeat(43) }))
    expect(res.ok).toBe(false)
    expect(res.message).toContain("geçersiz")
  })

  it("doğrulama başarılı, tek kullanımlık", async () => {
    // yeniden gönderilen son e-postadaki jeton geçerli olmalı (eskiler silindi)
    const ok = await verifyEmailAction(initialActionState, fd({ token: verifyToken }))
    expect(ok.ok).toBe(true)
    const user = await prisma.user.findUniqueOrThrow({ where: { email } })
    expect(user.emailVerified).not.toBeNull()
    expect(user.passwordHash).toMatch(/^\$argon2id\$/)
    const again = await verifyEmailAction(initialActionState, fd({ token: verifyToken }))
    expect(again.ok).toBe(false)
  })

  it("süresi dolmuş doğrulama jetonu reddedilir", async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email } })
    const { createEmailToken } = await import("@/lib/services/email-tokens")
    const raw = await createEmailToken(user.id, "VERIFY_EMAIL")
    await prisma.emailToken.updateMany({ where: { tokenHash: hashToken(raw) }, data: { expiresAt: new Date(Date.now() - 1000) } })
    const res = await verifyEmailAction(initialActionState, fd({ token: raw }))
    expect(res.ok).toBe(false)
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
    const { createEmailToken } = await import("@/lib/services/email-tokens")
    const raw = await createEmailToken(user.id, "RESET_PASSWORD")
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
  it("saldırgan kaydeder, kurban yeniden kaydolur ve kurbanın bağlantısıyla doğrular: yalnızca kurbanın şifresi çalışır", async () => {
    const victim = `pre-${run}@test.campinly.local`
    const mk = (pw: string, u: string) => fd({ email: victim, username: u, password: pw, passwordConfirm: pw, kvkkAccepted: "on", abroadConsent: "on" })
    await prisma.$executeRaw`DELETE FROM rate_limit WHERE key LIKE 'auth:%'`
    expect((await registerAction(initialActionState, mk("Saldirgan-Parola-1!", `pa_${run}`.slice(0, 20)))).ok).toBe(true)
    const attackerMail = await mailTo(victim, "doğrula", 1)
    const attackerToken = tokenFrom(attackerMail.text, "/e-posta-dogrula")

    // Doğrulanmamış hesapta şifre yazılı değil
    expect((await prisma.user.findUniqueOrThrow({ where: { email: victim } })).passwordHash).toBeNull()
    // Saldırgan kendi şifresiyle "doğrulanmamış" yanıtını alır (kendi kaydı) ama giriş yapamaz
    const early = await loginAction(initialActionState, fd({ email: victim, password: "Saldirgan-Parola-1!" }))
    expect(early.ok).toBe(false)
    expect(early.values?.unverified).toBe("1")

    expect((await registerAction(initialActionState, mk("Kurban-Parola-2026!", `pv_${run}`.slice(0, 20)))).ok).toBe(true)
    const victimMail = await mailTo(victim, "doğrula", 2)
    const victimToken = tokenFrom(victimMail.text, "/e-posta-dogrula")
    expect(victimToken).not.toBe(attackerToken)

    // Kurbanın bağlantısı sonradan gelen saldırgan denemesiyle geçersizleşmemeli
    expect((await registerAction(initialActionState, mk("Saldirgan-Parola-3!", `pb_${run}`.slice(0, 20)))).ok).toBe(true)
    expect(await prisma.emailToken.count({ where: { user: { email: victim }, type: "VERIFY_EMAIL", usedAt: null } })).toBe(3)

    // Kurbanın bağlantısı yalnızca kurbanın şifresini uygular; kardeş jetonlar (saldırganınki) silinir
    expect((await verifyEmailAction(initialActionState, fd({ token: victimToken }))).ok).toBe(true)
    expect((await verifyEmailAction(initialActionState, fd({ token: attackerToken }))).ok).toBe(false)
    const bad = await loginAction(initialActionState, fd({ email: victim, password: "Saldirgan-Parola-1!" }))
    expect(bad.ok).toBe(false)
    expect(bad.message).toBe("E-posta veya şifre hatalı.")
    expect(await expectRedirect(loginAction(initialActionState, fd({ email: victim, password: "Kurban-Parola-2026!" })))).toBe("/")
    const u = await prisma.user.findUniqueOrThrow({ where: { email: victim } })
    expect(u.sessionsValidAfter).not.toBeNull()
  })
})
