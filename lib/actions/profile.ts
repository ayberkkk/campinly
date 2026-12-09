"use server"

import { updateTag } from "next/cache"

import { auth } from "@/auth"
import { can } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { prisma } from "@/lib/db"
import { getEnv } from "@/lib/env"
import { enforceRateLimit } from "@/lib/rate-limit"
import { userTag } from "@/lib/services/profile"
import { containsLinkStrict } from "@/lib/validation/links"
import { parsePrefs, profileSchema } from "@/lib/validation/profile"
import type { ActionState } from "./types"

const GENERIC_ERROR = "Bir şeyler ters gitti. Lütfen daha sonra tekrar dene."

async function currentUser() {
  return toAuthzUser((await auth())?.user)
}

/**
 * Profil güncelle. Form alanları: displayName, bio, equipment (çoklu: aynı adla birden çok değer).
 * Kullanıcı adı değişmez. Yeni üye (approvedPostCount < eşik) bio'da bağlantı yazamaz.
 */
export async function updateProfileAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const rawName = formData.get("displayName")
  const rawBio = formData.get("bio")
  const equipment = formData.getAll("equipment").filter((v): v is string => typeof v === "string")
  const values: Record<string, string> = { displayName: typeof rawName === "string" ? rawName : "", bio: typeof rawBio === "string" ? rawBio : "", equipment: equipment.join(",") }

  const user = await currentUser()
  if (!user) return { message: "Giriş yapmalısın.", values }
  if (!can(user, "account.manage")) return { message: "Bu işlem için yetkin yok.", values }
  // Hız sınırı önce: geçersiz denemeler de sayılır
  const rl = await enforceRateLimit("profile:update", user.id)
  if (!rl.ok) return { message: rl.message, values }

  const parsed = profileSchema.safeParse({ displayName: values.displayName, bio: values.bio, equipment })
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const i of parsed.error.issues) (fieldErrors[String(i.path[0] ?? "_form")] ??= []).push(i.message)
    return { fieldErrors, values }
  }

  try {
    if (parsed.data.bio && containsLinkStrict(parsed.data.bio)) {
      const dbUser = await prisma.user.findUnique({ where: { id: user.id }, select: { approvedPostCount: true } })
      if ((dbUser?.approvedPostCount ?? 0) < getEnv().NEW_USER_LINK_THRESHOLD) {
        return { fieldErrors: { bio: ["Yeni üyelerin profilinde bağlantı olamaz. Birkaç katkı sonra bu sınır kalkar."] }, values }
      }
    }
    await prisma.user.update({ where: { id: user.id }, data: { displayName: parsed.data.displayName, bio: parsed.data.bio, equipment: parsed.data.equipment } })
    updateTag(userTag(user.id))
    return { ok: true, message: "Profilin güncellendi.", values }
  } catch (err) {
    console.error("[updateProfileAction]", err)
    return { message: GENERIC_ERROR, values }
  }
}

/** Bildirim tercihleri: dört onay kutusu (notifyInAppTopicReply, notifyEmailTopicReply, notifyInAppReviewReply, notifyEmailReviewReply). */
export async function updateNotificationPrefsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await currentUser()
  if (!user) return { message: "Giriş yapmalısın." }
  if (!can(user, "account.manage")) return { message: "Bu işlem için yetkin yok." }
  try {
    const rl = await enforceRateLimit("profile:update", user.id)
    if (!rl.ok) return { message: rl.message }
    await prisma.user.update({ where: { id: user.id }, data: parsePrefs(formData) })
    return { ok: true, message: "Bildirim tercihlerin kaydedildi." }
  } catch (err) {
    console.error("[updateNotificationPrefsAction]", err)
    return { message: GENERIC_ERROR }
  }
}
