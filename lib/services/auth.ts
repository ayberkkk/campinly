import { prisma, Prisma } from "@/lib/db"
import { getEnv } from "@/lib/env"
import { burnPasswordCheck, hashPassword, verifyPassword } from "@/lib/auth/password"
import { loginBlock, suspendedMessage } from "@/lib/auth/user-state"
import { alreadyRegisteredMail, resetPasswordMail, sendMailSafe, verifyEmailMail } from "@/lib/mail"
import { runInBackground } from "@/lib/mail/background"
import { enforceRateLimit, peekRateLimit, resetRateLimit } from "@/lib/rate-limit"
import { recordConsents } from "@/lib/services/consent"
import {
  consumeResetToken,
  consumeVerifyCode,
  createResetToken,
  createVerifyCode,
  newVerifyId,
  pendingVerifications,
  renewVerifyCode,
} from "@/lib/services/email-tokens"

/**
 * Kimlik doğrulama iş mantığı (Next/Auth.js'ten bağımsız; server action'lar ve testler kullanır).
 * Hesap varlığını sızdıran yanıtlar yerine genel mesajlar döner.
 */

export const GENERIC_REGISTER_MESSAGE =
  "Kayıt işlemin alındı. E-posta adresine 6 haneli bir doğrulama kodu gönderdik. Kod 5 dakika geçerlidir."
export const GENERIC_RESEND_MESSAGE =
  "Yeni bir kod gönderdik; önceki kod artık geçersiz. Gelen kutunu ve istenmeyen klasörünü kontrol et."
export const GENERIC_RESET_MESSAGE =
  "Bu e-posta adresiyle kayıtlı bir hesap varsa şifre sıfırlama bağlantısı gönderdik. Bağlantı 1 saat geçerlidir."

function siteUrl(path: string): string {
  return `${getEnv().NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "")}${path}`
}

export function resetUrl(token: string): string {
  return siteUrl(`/sifre-sifirla?token=${encodeURIComponent(token)}`)
}

function queueVerifyMail(email: string, username: string, code: string) {
  runInBackground("verify-mail", () => sendMailSafe(email, verifyEmailMail({ username, code }), "verify-email"))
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
  /** verifyId: kodu bu tarayıcıya bağlayan çerez değeri. Adres zaten kayıtlıysa sahte bir kimlik döner; yanıt aynı görünür. */
  | { ok: true; message: string; verifyId: string }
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
      // denemesinde yazılmaz; yeni şifre özeti yalnızca bu denemede "bekler" ve e-postaya giden
      // kod, denemeyi yapan tarayıcıda girilince uygulanır. Diğer denemeler kendi şifreleriyle geçerli kalır.
      const { id, code } = await createVerifyCode(existing.id, passwordHash)
      queueVerifyMail(existing.email, existing.username, code)
      return { ok: true, message: GENERIC_REGISTER_MESSAGE, verifyId: id }
    } else if (existing.status !== "DELETED") {
      runInBackground("already-registered-mail", () =>
        sendMailSafe(
          existing.email,
          alreadyRegisteredMail({ username: existing.username, loginUrl: siteUrl("/giris"), resetUrl: siteUrl("/sifremi-unuttum") }),
          "already-registered",
        ),
      )
    }
    return { ok: true, message: GENERIC_REGISTER_MESSAGE, verifyId: newVerifyId() }
  }

  const usernameTaken = await prisma.user.findUnique({ where: { username: input.username }, select: { id: true } })
  if (usernameTaken) {
    return { ok: false, fieldErrors: { username: ["Bu kullanıcı adı alınmış. Lütfen başka bir ad dene."] } }
  }

  let created: { email: string; username: string; verifyId: string; code: string }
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
      const { id: verifyId, code } = await createVerifyCode(user.id, passwordHash, tx)
      return { email: user.email, username: user.username, verifyId, code }
    })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const target = String((err.meta as { target?: unknown } | undefined)?.target ?? "")
      if (target.includes("username")) {
        return { ok: false, fieldErrors: { username: ["Bu kullanıcı adı alınmış. Lütfen başka bir ad dene."] } }
      }
      // E-posta yarışı: genel yanıt
      return { ok: true, message: GENERIC_REGISTER_MESSAGE, verifyId: newVerifyId() }
    }
    throw err
  }

  queueVerifyMail(created.email, created.username, created.code)
  return { ok: true, message: GENERIC_REGISTER_MESSAGE, verifyId: created.verifyId }
}

// ---------------------------------------------------------------------------
// E-posta doğrulama
// ---------------------------------------------------------------------------

const BAD_CODE = "Kod hatalı ya da süresi dolmuş. Kontrol edip tekrar dene veya yeni kod iste."

/** `verifyId` tarayıcının çerezinden gelir (bkz. email-tokens.ts). Kod başına 5 deneme. */
export async function verifyEmailCode(verifyId: string, code: string, ip: string): Promise<{ ok: boolean; message: string }> {
  const ipLimit = await enforceRateLimit("auth:verify:ip", ip)
  if (!ipLimit.ok) return { ok: false, message: ipLimit.message }
  const tries = await enforceRateLimit("auth:code:try", verifyId)
  if (!tries.ok) return { ok: false, message: "Bu kodla çok fazla deneme yaptın. Yeni bir kod iste." }

  // Hesap başına günlük üst sınır: çok sayıda kayıt denemesi açıp kod tahmin etmeyi durdurur. Yanıt bilerek geneldir.
  const owner = await prisma.emailToken.findUnique({ where: { id: verifyId }, select: { userId: true } })
  if (owner && !(await peekRateLimit("auth:code:user", owner.userId)).ok) return { ok: false, message: BAD_CODE }

  const done = await prisma.$transaction(async (tx) => {
    const consumed = await consumeVerifyCode(verifyId, code, tx)
    if (!consumed) return false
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
    return true
  })
  if (!done) {
    if (owner) await enforceRateLimit("auth:code:user", owner.userId)
    return { ok: false, message: BAD_CODE }
  }
  return { ok: true, message: "E-posta adresin doğrulandı. Şimdi giriş yapabilirsin." }
}

export async function resendVerifyCode(verifyId: string, ip: string): Promise<{ ok: boolean; message: string }> {
  const ipLimit = await enforceRateLimit("auth:resend:ip", ip)
  if (!ipLimit.ok) return { ok: false, message: ipLimit.message }
  const idLimit = await enforceRateLimit("auth:resend:id", verifyId)
  if (!idLimit.ok) return { ok: false, message: idLimit.message }

  const fresh = await renewVerifyCode(verifyId)
  const user = fresh && (await prisma.user.findUnique({ where: { id: fresh.userId } }))
  if (fresh && user && user.status === "ACTIVE" && !user.emailVerified) queueVerifyMail(user.email, user.username, fresh.code)
  await resetRateLimit("auth:code:try", verifyId)
  return { ok: true, message: GENERIC_RESEND_MESSAGE }
}

/**
 * Şifresi doğru ama e-postası doğrulanmamış üye (başka cihaz ya da silinmiş çerez): girdiği şifreyle eşleşen kayıt
 * denemesini bulur, kodun süresi dolmuşsa yenisini gönderir. Yalnızca attemptLogin "unverified" dönünce çağrılır.
 */
export async function resumeVerification(email: string, password: string, ip: string): Promise<string | null> {
  const user = await prisma.user.findUnique({ where: { email } })
  if (!user || user.emailVerified || user.status !== "ACTIVE") return null
  for (const p of await pendingVerifications(user.id)) {
    if (!p.pendingPasswordHash || !(await verifyPassword(p.pendingPasswordHash, password))) continue
    if (p.expiresAt <= new Date()) await resendVerifyCode(p.id, ip)
    return p.id
  }
  if (!user.passwordHash || !(await verifyPassword(user.passwordHash, password))) return null
  if (!(await enforceRateLimit("auth:resend:ip", ip)).ok) return null
  // Özet aynen taşınır: sonraki girişlerde bu deneme yukarıda bulunur, her girişte yeni e-posta gitmez.
  const { id, code } = await createVerifyCode(user.id, user.passwordHash)
  queueVerifyMail(user.email, user.username, code)
  return id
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
    const token = await createResetToken(user.id)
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
    const consumed = await consumeResetToken(rawToken, tx)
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
    const pending = await pendingVerifications(user.id)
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
      message: "Giriş yapmak için önce e-posta adresini doğrulaman gerekiyor.",
    }
  }

  await resetRateLimit("auth:login:fail", failKey)
  return {
    ok: true,
    user: { id: user.id, email: user.email, name: user.displayName, image: user.image },
  }
}
