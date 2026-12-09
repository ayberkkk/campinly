"use server"

import { AuthError } from "next-auth"
import { updateTag } from "next/cache"
import { redirect } from "next/navigation"

import { signIn, signOut, unstable_update } from "@/auth"
import { can } from "@/lib/authz"
import { verifyPassword } from "@/lib/auth/password"
import { getLiveAccountUser } from "@/lib/auth/live-user"
import { isRecentAuth } from "@/lib/auth/recent-auth"
import { prisma } from "@/lib/db"
import { enforceRateLimit } from "@/lib/rate-limit"
import { AccountUnavailableError, changePassword, deleteAccount, LastAdminError, requestSetPassword } from "@/lib/services/account"
import { removeAvatar } from "@/lib/services/avatar"
import { userTag } from "@/lib/services/profile"
import { ACCOUNT_DELETED_PATH, changePasswordSchema, deleteAccountSchema, usernameMatches } from "@/lib/validation/account"
import type { ActionState } from "./types"

const GENERIC_ERROR = "Bir şeyler ters gitti. Lütfen daha sonra tekrar dene."

function str(fd: FormData, key: string): string {
  const v = fd.get(key)
  return typeof v === "string" ? v : ""
}

function fieldErrorsOf(error: { issues: { path: PropertyKey[]; message: string }[] }): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const i of error.issues) (out[i.path.length ? String(i.path[0]) : "_form"] ??= []).push(i.message)
  return out
}

async function currentUser() {
  return (await getLiveAccountUser())?.user ?? null
}

/**
 * Şifre değiştir. Form alanları: currentPassword, password, passwordConfirm (şifreler `values`'a ASLA yazılmaz).
 * Başarıda tüm oturumlar düşer; bu cihazın oturumu yeni şifreyle yeniden açılır (başarısız olursa kullanıcı çıkış yapmış olur
 * ve mesajda bu belirtilir). Şifresiz (yalnızca Google) üyede `no_password` mesajı döner: `requestSetPasswordAction` kullanılmalı.
 */
export async function changePasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await currentUser()
  if (!user) return { message: "Giriş yapmalısın." }
  if (!can(user, "account.manage")) return { message: "Bu işlem için yetkin yok." }
  const parsed = changePasswordSchema.safeParse({
    currentPassword: str(formData, "currentPassword"),
    password: str(formData, "password"),
    passwordConfirm: str(formData, "passwordConfirm"),
  })
  if (!parsed.success) return { ok: false, message: "Lütfen formdaki hataları düzelt.", fieldErrors: fieldErrorsOf(parsed.error) }

  try {
    const res = await changePassword({ userId: user.id, currentPassword: parsed.data.currentPassword, newPassword: parsed.data.password })
    if (!res.ok) {
      return res.reason === "wrong_current"
        ? { ok: false, fieldErrors: { currentPassword: [res.message] } }
        : { ok: false, message: res.message }
    }
    // Bu cihazın oturumunu yeni şifreyle yenile (sessionsValidAfter öncesi jeton düştü). Hız sınırı/doğrulama authorize() içinde.
    try {
      await signIn("credentials", { email: res.email, password: parsed.data.password, redirect: false })
    } catch (err) {
      if (!(err instanceof AuthError)) console.error("[changePasswordAction] oturum yenilenemedi", err)
      return { ok: true, message: "Şifren değişti. Güvenlik için yeniden giriş yapman gerekiyor." }
    }
    return { ok: true, message: "Şifren değişti. Diğer cihazlardaki oturumların en geç birkaç dakika içinde kapanır." }
  } catch (err) {
    console.error("[changePasswordAction]", err)
    return { ok: false, message: GENERIC_ERROR }
  }
}

/** Şifresiz (Google) üye için "Şifre belirle": e-postaya tek kullanımlık bağlantı gönderir (alanı yok). */
export async function requestSetPasswordAction(_prev: ActionState, _formData: FormData): Promise<ActionState> {
  void _formData
  const user = await currentUser()
  if (!user) return { message: "Giriş yapmalısın." }
  if (!can(user, "account.manage")) return { message: "Bu işlem için yetkin yok." }
  try {
    const res = await requestSetPassword(user.id)
    return { ok: res.ok, message: res.message }
  } catch (err) {
    console.error("[requestSetPasswordAction]", err)
    return { ok: false, message: GENERIC_ERROR }
  }
}

/** Yüklenmiş avatarı kaldırır (alanı yok). Yükleme: `POST /api/account/avatar`. */
export async function removeAvatarAction(_prev: ActionState, _formData: FormData): Promise<ActionState> {
  void _formData
  const user = await currentUser()
  if (!user) return { message: "Giriş yapmalısın." }
  if (!can(user, "account.manage")) return { message: "Bu işlem için yetkin yok." }
  try {
    const rl = await enforceRateLimit("account:avatar", user.id)
    if (!rl.ok) return { message: rl.message }
    await removeAvatar(user.id)
    updateTag(userTag(user.id))
    try {
      await unstable_update({}) // jetondaki picture'ı hemen yenile
    } catch (err) {
      console.error("[removeAvatarAction] oturum tazelenemedi", err)
    }
    return { ok: true, message: "Profil fotoğrafın kaldırıldı." }
  } catch (err) {
    console.error("[removeAvatarAction]", err)
    return { ok: false, message: GENERIC_ERROR }
  }
}

/**
 * Hesabı kalıcı olarak sil. Form alanları: confirmUsername, contentMode ("anonymize" | "delete"), password
 * (şifresi olan üye için zorunlu). Başarıda oturum kapanır ve `ACCOUNT_DELETED_PATH`'e (`/?hesap-silindi=1`) yönlenir
 * (bu yüzden başarıda dönmez). Hız sınırı: account:delete (3/saat, yanlış denemeler dahil).
 */
export async function deleteAccountAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values: Record<string, string> = { confirmUsername: str(formData, "confirmUsername"), contentMode: str(formData, "contentMode") }
  const live = await getLiveAccountUser()
  if (!live) return { message: "Giriş yapmalısın.", values }
  const user = live.user
  if (!can(user, "account.manage")) return { message: "Bu işlem için yetkin yok.", values }

  const parsed = deleteAccountSchema.safeParse({
    confirmUsername: str(formData, "confirmUsername"),
    password: str(formData, "password") || undefined,
    contentMode: str(formData, "contentMode") || undefined,
  })
  if (!parsed.success) return { ok: false, message: "Lütfen formdaki hataları düzelt.", fieldErrors: fieldErrorsOf(parsed.error), values }

  let tags: string[]
  try {
    const dbUser = await prisma.user.findUnique({ where: { id: user.id }, select: { username: true, passwordHash: true, status: true } })
    if (!dbUser || dbUser.status === "DELETED") return { ok: false, message: "Hesap bulunamadı.", values }
    if (!usernameMatches(parsed.data.confirmUsername, dbUser.username)) {
      return { ok: false, fieldErrors: { confirmUsername: ["Kullanıcı adı eşleşmiyor."] }, values }
    }
    // Şifresiz (yalnızca Google) hesap: şifre yerine yakın zamanda giriş şart (çalıntı/açık kalmış oturumla silinmesin).
    if (!dbUser.passwordHash && !isRecentAuth(live.authAt)) {
      return {
        ok: false,
        message: "Güvenlik için hesabını silmeden önce son 10 dakika içinde giriş yapmış olmalısın. Google ile yeniden giriş yapıp tekrar dene.",
        values: { ...values, reauth: "1" },
      }
    }
    // Hız sınırı kullanıcı adı eşleştikten sonra tüketilir (şifre denemeleri dahil): account:delete 3/saat
    const rl = await enforceRateLimit("account:delete", user.id)
    if (!rl.ok) return { message: rl.message, values }
    if (dbUser.passwordHash) {
      if (!parsed.data.password) return { ok: false, fieldErrors: { password: ["Onay için şifreni gir."] }, values }
      if (!(await verifyPassword(dbUser.passwordHash, parsed.data.password))) {
        return { ok: false, fieldErrors: { password: ["Şifre hatalı."] }, values }
      }
    }
    const res = await deleteAccount({ userId: user.id, contentMode: parsed.data.contentMode })
    tags = res.tags
  } catch (err) {
    if (err instanceof LastAdminError) return { ok: false, message: "Tek aktif yönetici olduğun için hesabını silemezsin. Önce başka bir yöneticiyi yetkilendir.", values }
    if (err instanceof AccountUnavailableError) return { ok: false, message: "Hesap bulunamadı.", values }
    console.error("[deleteAccountAction]", err)
    return { ok: false, message: GENERIC_ERROR, values }
  }

  for (const t of tags) updateTag(t)
  try {
    await signOut({ redirect: false })
  } catch (err) {
    console.error("[deleteAccountAction] çıkış yapılamadı", err)
  }
  redirect(ACCOUNT_DELETED_PATH)
}
