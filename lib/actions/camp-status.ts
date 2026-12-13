"use server"

import { revalidateTag, updateTag } from "next/cache"

import { auth } from "@/auth"
import { can, deniedMessage } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { prisma } from "@/lib/db"
import { enforceRateLimit } from "@/lib/rate-limit"
import { campsiteTag } from "@/lib/services/campsites"
import { userTag } from "@/lib/services/profile"
import { CampsiteGoneError } from "@/lib/services/campsite-lock"
import { setFavorite, setStayed } from "@/lib/services/camp-status"
import type { ActionState } from "./types"

async function toggle(formData: FormData, kind: "favorite" | "stay"): Promise<ActionState> {
  const slug = formData.get("slug")
  const on = formData.get("on") === "1"
  if (typeof slug !== "string" || !slug) return { message: "Kamp alanı bulunamadı." }
  const user = toAuthzUser((await auth())?.user)
  if (!user) return { message: "Giriş yapmalısın." }
  if (!can(user, kind === "favorite" ? "favorite.manage" : "stay.mark")) return { message: deniedMessage(user) }
  try {
    const camp = await prisma.campsite.findFirst({ where: { slug, status: "PUBLISHED" }, select: { id: true } })
    if (!camp) return { message: "Kamp alanı bulunamadı." }
    const rl = await enforceRateLimit("review:edit", user.id)
    if (!rl.ok) return { message: rl.message }
    if (kind === "favorite") await setFavorite(user.id, camp.id, on)
    else {
      await setStayed(user.id, camp.id, on)
      revalidateTag(campsiteTag(slug), "max")
      updateTag(userTag(user.id)) // profil: "Gittiğim kamplar", sayaç, rozet
    }
    return { ok: true }
  } catch (err) {
    if (err instanceof CampsiteGoneError) return { message: "Bu kamp alanı artık yayında değil; sayfayı yenile." }
    console.error("[camp-status]", err)
    return { message: "Bir şeyler ters gitti. Lütfen daha sonra tekrar dene." }
  }
}

export async function toggleFavoriteAction(_prev: ActionState, formData: FormData) {
  return toggle(formData, "favorite")
}
export async function toggleStayAction(_prev: ActionState, formData: FormData) {
  return toggle(formData, "stay")
}
