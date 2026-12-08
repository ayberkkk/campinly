import { prisma, Prisma } from "@/lib/db"
import { getEnv } from "@/lib/env"
import { burnPasswordCheck, hashPassword, verifyPassword } from "@/lib/auth/password"
import { loginBlock, suspendedMessage } from "@/lib/auth/user-state"
import { alreadyRegisteredMail, resetPasswordMail, sendMailSafe, verifyEmailMail } from "@/lib/mail"
import { runInBackground } from "@/lib/mail/background"
import { enforceRateLimit, peekRateLimit, resetRateLimit } from "@/lib/rate-limit"
import { recordConsents } from "@/lib/services/consent"
import { consumeEmailToken, createEmailToken } from "@/lib/services/email-tokens"

/**
 * Kimlik doğrulama iş mantığı (Next/Auth.js'ten bağımsız; server action'lar ve testler kullanır).
 * Hesap varlığını sızdıran yanıtlar yerine genel mesajlar döner.
 */

export const GENERIC_REGISTER_MESSAGE =
  "Kayıt işlemin alındı. E-posta adresine bir doğrulama bağlantısı gönderdik. Gelen kutunu ve istenmeyen klasörünü kontrol et; bağlantı 24 saat geçerlidir."
export const GENERIC_RESEND_MESSAGE =
  "Bu e-posta adresiyle doğrulanmamış bir hesap varsa yeni bir doğrulama bağlantısı gönderdik. Gelen kutunu ve istenmeyen klasörünü kontrol et."
export const GENERIC_RESET_MESSAGE =
  "Bu e-posta adresiyle kayıtlı bir hesap varsa şifre sıfırlama bağlantısı gönderdik. Bağlantı 1 saat geçerlidir."

function siteUrl(path: string): string {
  return `${getEnv().NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "")}${path}`
}

export function verifyUrl(token: string): string {
  return siteUrl(`/e-posta-dogrula?token=${encodeURIComponent(token)}`)
}
export function resetUrl(token: string): string {
  return siteUrl(`/sifre-sifirla?token=${encodeURIComponent(token)}`)
}

function queueVerifyMail(email: string, username: string, token: string) {
  runInBackground("verify-mail", () => sendMailSafe(email, verifyEmailMail({ username, url: verifyUrl(token) }), "verify-email"))
}

// ---------------------------------------------------------------------------
// Kayıt
// ---------------------------------------------------------------------------

export type RegisterInput = {
  email: string
  username: string
  password: string
  consents: { kvkk: boolean; abroad: boolean; marketing: boolean }
  ip: string
}

export type RegisterResult =
  | { ok: true; message: string }
  | { ok: false; message?: string; fieldErrors?: Record<string, string[]> }

export async function registerUser(input: RegisterInput): Promise<RegisterResult> {
  const ipLimit = await enforceRateLimit("auth:register:ip", input.ip)
  if (!ipLimit.ok) return { ok: false, message: ipLimit.message }
  const emailLimit = await enforceRateLimit("auth:register:email", input.email)
  if (!emailLimit.ok) return { ok: false, message: emailLimit.message }

  // Hesap var/yok zamanlama farkını azaltmak için şifre her durumda hash'lenir.
  const passwordHash = await hashPassword(input.password)

  const existing = await prisma.user.findUnique({ where: { email: input.email } })
  if (existing) {
    // Genel yanıt: hesap varlığı sızdırılmaz.
    if (existing.status === "ACTIVE" && !existing.emailVerified) {
      // Öncü kayıt (pre-registration) saldırısı önlemi: doğrulanmamış hesabın şifresi ASLA kayıt
      // denemesinde yazılmaz; yeni şifre özeti yalnızca bu jetonda "bekler" ve e-posta sahibi
      // bağlantıyı tıklayınca uygulanır. Eski jetonlar (en fazla 3) kendi şifreleriyle geçerli kalır:
      // kurbanın kendi bağlantısı, saldırganın sonraki denemesiyle geçersizleşmez.
      const token = await createEmailToken(existing.id, "VERIFY_EMAIL", prisma, { pendingPasswordHash: passwordHash })
      queueVerifyMail(existing.email, existing.username, token)
    } else if (existing.status !== "DELETED") {
      runInBackground("already-registered-mail", () =>
        sendMailSafe(
          existing.email,
          alreadyRegisteredMail({ username: existing.username, loginUrl: siteUrl("/giris"), resetUrl: siteUrl("/sifremi-unuttum") }),
          "already-registered",
        ),
      )
    }
    return { ok: true, message: GENERIC_REGISTER_MESSAGE }
  }

  const usernameTaken = await prisma.user.findUnique({ where: { username: input.username }, select: { id: true } })
  if (usernameTaken) {
    return { ok: false, fieldErrors: { username: ["Bu kullanıcı adı alınmış. Lütfen başka bir ad dene."] } }
  }

  let created: { id: string; email: string; username: string; token: string }
  try {
    created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          username: input.username,
          displayName: input.username,
          // passwordHash bilerek boş: şifre, e-posta doğrulanınca jetondan uygulanır.
        },
      })
      await recordConsents(tx, user.id, input.consents, input.ip)
      const token = await createEmailToken(user.id, "VERIFY_EMAIL", tx, { pendingPasswordHash: passwordHash })
      return { id: user.id, email: user.email, username: user.username, token }
    })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const target = String((err.meta as { target?: unknown } | undefined)?.target ?? "")
      if (target.includes("username")) {
        return { ok: false, fieldErrors: { username: ["Bu kullanıcı adı alınmış. Lütfen başka bir ad dene."] } }
      }
      // E-posta yarışı: genel yanıt
      return { ok: true, message: GENERIC_REGISTER_MESSAGE }
    }
    throw err
  }

  queueVerifyMail(created.email, created.username, created.token)
  return { ok: true, message: GENERIC_REGISTER_MESSAGE }
}

// ---------------------------------------------------------------------------
// E-posta doğrulama
// ---------------------------------------------------------------------------

export async function verifyEmail(rawToken: string, ip: string): Promise<{ ok: boolean; message: string }> {
  const limit = await enforceRateLimit("auth:verify:ip", ip)
  if (!limit.ok) return { ok: false, message: limit.message }
  const result = await prisma.$transaction(async (tx) => {
    const consumed = await consumeEmailToken(rawToken, "VERIFY_EMAIL", tx)
    if (!consumed) return null
    const now = new Date()
    await tx.user.updateMany({
      where: { id: consumed.userId, emailVerified: null },
      data: {
        emailVerified: now,
        // Bekleyen şifre (varsa) yalnızca burada, e-posta sahipliği kanıtlanınca uygulanır.
        ...(consumed.pendingPasswordHash ? { passwordHash: consumed.pendingPasswordHash, sessionsValidAfter: now } : {}),
      },
    })
    await tx.emailToken.deleteMany({ where: { userId: consumed.userId, type: "VERIFY_EMAIL" } })
    return consumed
  })
  if (!result) {
    return {
      ok: false,
      message: "Doğrulama bağlantısı geçersiz, süresi dolmuş veya daha önce kullanılmış. Yeni bir bağlantı isteyebilirsin.",
    }
  }
  return { ok: true, message: "E-posta adresin doğrulandı. Şimdi giriş yapabilirsin." }
}

export async function resendVerification(email: string, ip: string): Promise<{ ok: boolean; message: string }> {
  const ipLimit = await enforceRateLimit("auth:resend:ip", ip)
  if (!ipLimit.ok) return { ok: false, message: ipLimit.message }
  const emailLimit = await enforceRateLimit("auth:resend:email", email)
  if (!emailLimit.ok) return { ok: false, message: emailLimit.message }

  const user = await prisma.user.findUnique({ where: { email } })
  if (user && user.status === "ACTIVE" && !user.emailVerified) {
    const token = await createEmailToken(user.id, "VERIFY_EMAIL", prisma, { inheritPending: true })
    queueVerifyMail(user.email, user.username, token)
  }
  return { ok: true, message: GENERIC_RESEND_MESSAGE }
}

// ---------------------------------------------------------------------------
// Şifre sıfırlama
// ---------------------------------------------------------------------------

export async function requestPasswordReset(email: string, ip: string): Promise<{ ok: boolean; message: string }> {
  const ipLimit = await enforceRateLimit("auth:reset:ip", ip)
  if (!ipLimit.ok) return { ok: false, message: ipLimit.message }
  const emailLimit = await enforceRateLimit("auth:reset:email", email)
  if (!emailLimit.ok) return { ok: false, message: emailLimit.message }

  const user = await prisma.user.findUnique({ where: { email } })
  if (user && user.status !== "DELETED") {
    const token = await createEmailToken(user.id, "RESET_PASSWORD")
    runInBackground("reset-mail", () =>
      sendMailSafe(user.email, resetPasswordMail({ username: user.username, url: resetUrl(token) }), "reset-password"),
    )
  }
  return { ok: true, message: GENERIC_RESET_MESSAGE }
}

export async function resetPassword(
  rawToken: string,
  newPassword: string,
  ip: string,
): Promise<{ ok: boolean; message: string }> {
  const limit = await enforceRateLimit("auth:resetconfirm:ip", ip)
  if (!limit.ok) return { ok: false, message: limit.message }

  const passwordHash = await hashPassword(newPassword)
  const done = await prisma.$transaction(async (tx) => {
    const consumed = await consumeEmailToken(rawToken, "RESET_PASSWORD", tx)
    if (!consumed) return false
    const user = await tx.user.findUnique({ where: { id: consumed.userId } })
    if (!user || user.status === "DELETED") return false
    const now = new Date()
    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        // Sıfırlama bağlantısı e-posta sahipliğini de kanıtlar.
        emailVerified: user.emailVerified ?? now,
        // Mevcut oturumları geçersiz kıl.
        sessionsValidAfter: now,
      },
    })
    await tx.emailToken.deleteMany({ where: { userId: user.id, type: "RESET_PASSWORD" } })
    return true
  })
  if (!done) {
    return { ok: false, message: "Sıfırlama bağlantısı geçersiz, süresi dolmuş veya daha önce kullanılmış. Yeni bir bağlantı iste." }
  }
  return { ok: true, message: "Şifren güncellendi." }
}

// ---------------------------------------------------------------------------
// Giriş (e-posta + şifre)
// ---------------------------------------------------------------------------

export type LoginUser = { id: string; email: string; name: string; image: string | null }

export type LoginResult =
  | { ok: true; user: LoginUser }
  | { ok: false; reason: "rate" | "invalid" | "unverified" | "suspended" | "deleted"; message: string }

const INVALID_MESSAGE = "E-posta veya şifre hatalı."

/**
 * Doğrulanmamış / askıdaki / silinmiş durumlar yalnızca DOĞRU şifre girildikten sonra
 * bildirilir; böylece hesap varlığı şifresiz sızdırılmaz.
 */
export async function attemptLogin(email: string, password: string, ip: string): Promise<LoginResult> {
  const ipLimit = await enforceRateLimit("auth:login:ip", ip)
  if (!ipLimit.ok) return { ok: false, reason: "rate", message: ipLimit.message }

  // Ödünleşim: başarısız-giriş sayacı IP+e-posta anahtarlıdır. Yalnızca e-postaya göre sınırlamak,
  // herhangi birinin hesap sahibini dışarıda bırakmasına (kilitlemesine) izin verirdi; bu yüzden
  // farklı IP'lerden dağıtık deneme tek hesapta IP başına sınırla durdurulur, e-posta başına
  // toplam kilit YOK. argon2 maliyeti ve IP başına giriş sınırı bunu pratikte yavaşlatır.
  const failKey = `${ip}|${email}`
  const peek = await peekRateLimit("auth:login:fail", failKey)
  if (!peek.ok) return { ok: false, reason: "rate", message: peek.message }

  const fail = async (): Promise<LoginResult> => {
    await enforceRateLimit("auth:login:fail", failKey)
    return { ok: false, reason: "invalid", message: INVALID_MESSAGE }
  }

  const user = await prisma.user.findUnique({ where: { email } })
  // Doğrulanmamış hesabın henüz passwordHash'i olmayabilir (şifre jetonda bekler). "Doğrulanmamış"
  // bilgisi yalnızca kayıtta verilen şifre (kayıtlı özet veya bekleyen jeton özeti) doğru girilince
  // verilir; aksi halde genel "hatalı" döner, hesap varlığı sızmaz.
  const candidates: string[] = []
  if (user?.passwordHash) candidates.push(user.passwordHash)
  if (user && !user.emailVerified) {
    const pending = await prisma.emailToken.findMany({
      where: { userId: user.id, type: "VERIFY_EMAIL", usedAt: null, expiresAt: { gt: new Date() }, pendingPasswordHash: { not: null } },
      select: { pendingPasswordHash: true },
    })
    for (const p of pending) if (p.pendingPasswordHash) candidates.push(p.pendingPasswordHash)
  }
  if (!user || candidates.length === 0) {
    await burnPasswordCheck(password)
    return fail()
  }
  let matched = false
  for (const h of candidates) if (await verifyPassword(h, password)) matched = true
  if (!matched) return fail()

  const block = loginBlock(user)
  if (block === "deleted") return fail() // silinmiş hesap yokmuş gibi davran
  if (block === "suspended") {
    return { ok: false, reason: "suspended", message: suspendedMessage(user.suspendedUntil) }
  }
  if (!user.emailVerified) {
    return {
      ok: false,
      reason: "unverified",
      message: "Giriş yapmak için önce e-posta adresini doğrulaman gerekiyor. Doğrulama e-postasını tekrar gönderebiliriz.",
    }
  }

  await resetRateLimit("auth:login:fail", failKey)
  return {
    ok: true,
    user: { id: user.id, email: user.email, name: user.displayName, image: user.image },
  }
}
