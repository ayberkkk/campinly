"use server"

import { AuthError } from "next-auth"
import { redirect } from "next/navigation"
import { z } from "zod"
import { signIn, signOut, unstable_update } from "@/auth"
import { prisma } from "@/lib/db"
import { suspendedMessage } from "@/lib/auth/user-state"
import { auth } from "@/auth"
import { recordConsents } from "@/lib/services/consent"
import { googleEnabled } from "@/lib/auth/providers"
import { safeCallbackUrl } from "@/lib/auth/safe-url"
import { clearVerifyCookie, readVerifyCookie, setVerifyCookie } from "@/lib/auth/verify-cookie"
import { getClientIp } from "@/lib/rate-limit"
import {
  registerUser,
  requestPasswordReset,
  resendVerifyCode,
  resetPassword,
  resumeVerification,
  verifyEmailCode,
} from "@/lib/services/auth"
import {
  consentSchema,
  emailOnlySchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyCodeSchema,
} from "@/lib/validation/auth"
import type { ActionState } from "./types"

const GENERIC_ERROR = "Bir şeyler ters gitti. Lütfen daha sonra tekrar dene."

function str(fd: FormData, key: string): string {
  const v = fd.get(key)
  return typeof v === "string" ? v : ""
}

function fieldErrorsOf(error: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const issue of error.issues) {
    const key = issue.path.length ? String(issue.path[0]) : "_form"
    ;(out[key] ??= []).push(issue.message)
  }
  return out
}

/** Hata durumunda formu doldurmak için: parola alanları HARİÇ. */
function safeValues(fd: FormData, keys: string[]): Record<string, string> {
  const v: Record<string, string> = {}
  for (const k of keys) v[k] = str(fd, k)
  return v
}

// ---------------------------------------------------------------------------

export async function registerAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = safeValues(formData, ["email", "username", "kvkkAccepted", "abroadConsent", "marketingConsent"])
  const parsed = registerSchema.safeParse({
    email: str(formData, "email"),
    username: str(formData, "username"),
    password: str(formData, "password"),
    passwordConfirm: str(formData, "passwordConfirm"),
    kvkkAccepted: str(formData, "kvkkAccepted"),
    abroadConsent: str(formData, "abroadConsent"),
    marketingConsent: str(formData, "marketingConsent"),
  })
  if (!parsed.success) {
    return { ok: false, message: "Lütfen formdaki hataları düzelt.", fieldErrors: fieldErrorsOf(parsed.error), values }
  }
  const d = parsed.data
  try {
    const res = await registerUser({
      email: d.email,
      username: d.username,
      password: d.password,
      consents: { kvkk: true, abroad: true, marketing: d.marketingConsent === "on" },
      ip: await getClientIp(),
    })
    if (res.ok) {
      await setVerifyCookie(res.verifyId)
      return { ok: true, message: res.message }
    }
    return { ok: false, message: res.message ?? "Lütfen formdaki hataları düzelt.", fieldErrors: res.fieldErrors, values }
  } catch (err) {
    console.error("[registerAction]", err)
    return { ok: false, message: GENERIC_ERROR, values }
  }
}

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = safeValues(formData, ["email"])
  const parsed = loginSchema.safeParse({
    email: str(formData, "email"),
    password: str(formData, "password"),
    callbackUrl: str(formData, "callbackUrl") || undefined,
  })
  if (!parsed.success) {
    return { ok: false, message: "Lütfen formdaki hataları düzelt.", fieldErrors: fieldErrorsOf(parsed.error), values }
  }
  const { email, password } = parsed.data
  const target = safeCallbackUrl(parsed.data.callbackUrl, "/")

  // Doğrulama (rate limit + şifre + durum) tek yerde: Credentials authorize() -> attemptLogin.
  // redirect:false iken signIn hata durumunda atmaz; hata `?error=...&code=...` içeren URL döner.
  let resultUrl: string
  try {
    resultUrl = await signIn("credentials", { email, password, redirect: false })
  } catch (err) {
    if (err instanceof AuthError) return mapLoginCode(err.type === "CredentialsSignin" ? (err as { code?: string }).code : undefined, email, password, values)
    console.error("[loginAction]", err)
    return { ok: false, message: GENERIC_ERROR, values }
  }
  const q = new URL(resultUrl, "http://localhost").searchParams
  if (q.get("error")) return mapLoginCode(q.get("code") ?? undefined, email, password, values)
  redirect(target)
}

async function mapLoginCode(code: string | undefined, email: string, password: string, values: Record<string, string>): Promise<ActionState> {
  switch (code) {
    case "unverified": {
      try {
        const id = await resumeVerification(email, password, await getClientIp())
        if (id) await setVerifyCookie(id)
      } catch (err) {
        console.error("[loginAction] doğrulama sürdürülemedi", err)
      }
      return {
        ok: false,
        message: "Giriş yapmak için önce e-posta adresini doğrulaman gerekiyor. Sana gönderdiğimiz 6 haneli kodu gir.",
        values: { ...values, unverified: "1" },
      }
    }
    case "suspended": {
      // Şifre doğrulandıktan sonra olduğu için askı bilgisi açıklanabilir.
      const u = await prisma.user.findUnique({ where: { email }, select: { suspendedUntil: true } })
      return { ok: false, message: suspendedMessage(u?.suspendedUntil ?? null), values }
    }
    case "rate_limited":
      return { ok: false, message: "Çok fazla deneme yaptın. Birkaç dakika sonra tekrar dene.", values }
    default:
      return { ok: false, message: "E-posta veya şifre hatalı.", values }
  }
}

const NO_PENDING = "Bu tarayıcıda bekleyen bir kayıt bulamadık. E-posta ve şifrenle giriş yapmayı dene; kodu oradan yeniden göndeririz."

export async function resendVerificationAction(): Promise<ActionState> {
  try {
    const id = await readVerifyCookie()
    if (!id) return { ok: false, message: NO_PENDING }
    return await resendVerifyCode(id, await getClientIp())
  } catch (err) {
    console.error("[resendVerificationAction]", err)
    return { ok: false, message: GENERIC_ERROR }
  }
}

export async function verifyEmailAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = verifyCodeSchema.safeParse(str(formData, "code"))
  if (!parsed.success) return { ok: false, fieldErrors: { code: parsed.error.issues.map((i) => i.message) } }
  try {
    const id = await readVerifyCookie()
    if (!id) return { ok: false, message: NO_PENDING }
    const res = await verifyEmailCode(id, parsed.data, await getClientIp())
    if (res.ok) await clearVerifyCookie()
    return { ok: res.ok, message: res.message }
  } catch (err) {
    console.error("[verifyEmailAction]", err)
    return { ok: false, message: GENERIC_ERROR }
  }
}

export async function requestPasswordResetAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = safeValues(formData, ["email"])
  const parsed = emailOnlySchema.safeParse({ email: str(formData, "email") })
  if (!parsed.success) return { ok: false, message: "Lütfen formdaki hataları düzelt.", fieldErrors: fieldErrorsOf(parsed.error), values }
  try {
    const res = await requestPasswordReset(parsed.data.email, await getClientIp())
    return { ok: res.ok, message: res.message, values }
  } catch (err) {
    console.error("[requestPasswordResetAction]", err)
    return { ok: false, message: GENERIC_ERROR, values }
  }
}

export async function resetPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = resetPasswordSchema.safeParse({
    token: str(formData, "token"),
    password: str(formData, "password"),
    passwordConfirm: str(formData, "passwordConfirm"),
  })
  if (!parsed.success) {
    return { ok: false, message: "Lütfen formdaki hataları düzelt.", fieldErrors: fieldErrorsOf(parsed.error) }
  }
  let res: { ok: boolean; message: string }
  try {
    res = await resetPassword(parsed.data.token, parsed.data.password, await getClientIp())
  } catch (err) {
    console.error("[resetPasswordAction]", err)
    return { ok: false, message: GENERIC_ERROR }
  }
  if (!res.ok) return { ok: false, message: res.message }
  redirect("/giris?sifirlandi=1")
}

export async function googleSignInAction(formData: FormData): Promise<void> {
  const redirectTo = safeCallbackUrl(str(formData, "callbackUrl"), "/")
  if (!googleEnabled) redirect("/giris?error=google_disabled")
  await signIn("google", { redirectTo })
}

export async function signOutAction(): Promise<void> {
  await signOut({ redirect: false })
  redirect("/")
}

/** Google ile gelen (veya rızası eskimiş) kullanıcıların KVKK/açık rıza onayı (/hesap/onay). */
export async function acceptConsentsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = consentSchema.safeParse({
    kvkkAccepted: str(formData, "kvkkAccepted"),
    abroadConsent: str(formData, "abroadConsent"),
    marketingConsent: str(formData, "marketingConsent"),
  })
  const values = safeValues(formData, ["kvkkAccepted", "abroadConsent", "marketingConsent"])
  if (!parsed.success) {
    return { ok: false, message: "Lütfen formdaki hataları düzelt.", fieldErrors: fieldErrorsOf(parsed.error), values }
  }
  const session = await auth()
  if (!session?.user?.id) redirect("/giris")
  try {
    const ip = await getClientIp()
    await prisma.$transaction((tx) =>
      recordConsents(tx, session.user.id, { kvkk: true, abroad: true, marketing: parsed.data.marketingConsent === "on" }, ip),
    )
    // Jetondaki needsConsent bayrağını hemen yenile (jwt callback trigger="update").
    await unstable_update({})
  } catch (err) {
    console.error("[acceptConsentsAction]", err)
    return { ok: false, message: GENERIC_ERROR, values }
  }
  redirect(safeCallbackUrl(str(formData, "callbackUrl"), "/"))
}
