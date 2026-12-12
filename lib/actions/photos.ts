"use server"

import { revalidatePath, revalidateTag, updateTag } from "next/cache"

import { auth } from "@/auth"
import { can } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { prisma } from "@/lib/db"
import { enforceRateLimit } from "@/lib/rate-limit"
import { campsiteTag } from "@/lib/services/campsites"
import { userTag } from "@/lib/services/profile"
import { deletePhoto } from "@/lib/services/photos"
import type { ActionState } from "./types"

export async function deletePhotoAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const id = formData.get("id")
  if (typeof id !== "string" || !id) return { message: "Fotoğraf bulunamadı." }
  const user = toAuthzUser((await auth())?.user)
  if (!user) return { message: "Giriş yapmalısın." }
  try {
    const p = await prisma.photo.findUnique({ where: { id }, select: { uploaderId: true, forumPostId: true, campsite: { select: { slug: true } } } })
    if (!p) return { message: "Fotoğraf bulunamadı." }
    // Forum iletisi fotoğrafı ileti düzenlenerek çıkarılır (konu önbelleği orada tazelenir).
    if (p.forumPostId) return { message: "Bu fotoğrafı iletini düzenleyerek kaldırabilirsin." }
    if (!can(user, "photo.delete", { ownerId: p.uploaderId ?? undefined })) return { message: "Bu işlem için yetkin yok." }
    const rl = await enforceRateLimit("review:edit", user.id)
    if (!rl.ok) return { message: rl.message }
    await deletePhoto(id)
    if (p.uploaderId) updateTag(userTag(p.uploaderId))
    if (p.campsite?.slug) {
      revalidateTag(campsiteTag(p.campsite.slug), "max")
      revalidatePath(`/kamp/${p.campsite.slug}/fotograf`)
    }
    return { ok: true, message: "Fotoğraf silindi." }
  } catch (err) {
    console.error("[deletePhotoAction]", err)
    return { message: "Bir şeyler ters gitti. Lütfen daha sonra tekrar dene." }
  }
}
