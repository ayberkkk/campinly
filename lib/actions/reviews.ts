"use server"

import { redirect } from "next/navigation"
import { updateTag } from "next/cache"
import { z } from "zod"

import { auth } from "@/auth"
import { can } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { prisma } from "@/lib/db"
import { getEnv } from "@/lib/env"
import { enforceRateLimit } from "@/lib/rate-limit"
import { userTag } from "@/lib/services/profile"
import { campsiteTag } from "@/lib/services/campsites"
import { CampsiteGoneError } from "@/lib/services/campsite-lock"
import { deleteReview, saveReview, WrittenReviewError } from "@/lib/services/reviews"
import { trustedPostCount } from "@/lib/services/trust"
import { containsLinkStrict as containsLink } from "@/lib/validation/links"
import { reviewSchema } from "@/lib/validation/review"
import type { ActionState } from "./types"

const GENERIC_ERROR = "Bir şeyler ters gitti. Lütfen daha sonra tekrar dene."
const FIELDS = ["overall", "cleanliness", "quiet", "safety", "scenery", "access", "body", "visitedOn", "stayType"]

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

async function findCampsite(slug: string) {
  if (!/^[a-z0-9-]{1,200}$/.test(slug)) return null
  return prisma.campsite.findFirst({ where: { slug, status: "PUBLISHED" }, select: { id: true, slug: true } })
}

export async function saveReviewAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values: Record<string, string> = {}
  for (const k of FIELDS) values[k] = str(formData, k)
  const slug = str(formData, "slug")

  const session = await auth()
  const user = toAuthzUser(session?.user)
  if (!user) return { message: "Yorum yazmak için giriş yapmalısın.", values }
  if (!can(user, "review.create")) {
    return { message: "Yorum yazabilmek için e-postanı doğrulamış olmalı ve güncel onaylarını vermiş olmalısın.", values }
  }

  const camp = await findCampsite(slug)
  if (!camp) return { message: "Bu kamp alanı bulunamadı.", values }

  const parsed = reviewSchema.safeParse(Object.fromEntries(FIELDS.map((k) => [k, values[k]])))
  if (!parsed.success) return { message: "Formda düzeltmen gereken alanlar var.", fieldErrors: fieldErrorsOf(parsed.error), values }

  try {
    if ((await trustedPostCount(user.id)) < getEnv().NEW_USER_LINK_THRESHOLD && containsLink(parsed.data.body)) {
      return {
        message: "Formda düzeltmen gereken alanlar var.",
        fieldErrors: { body: ["Yeni üyelerin yorumlarında bağlantı olamaz. Birkaç yorum sonra bu sınır kalkar."] },
        values,
      }
    }

    const existing = await prisma.review.findUnique({
      where: { campsiteId_authorId: { campsiteId: camp.id, authorId: user.id } },
      select: { status: true },
    })
    const isNew = !existing || existing.status === "DELETED"
    const rl = await enforceRateLimit(isNew ? "review:create" : "review:edit", user.id)
    if (!rl.ok) return { message: rl.message, values }

    await saveReview({ campsiteId: camp.id, userId: user.id, input: parsed.data })
    updateTag(campsiteTag(camp.slug))
    updateTag(userTag(user.id))
  } catch (err) {
    if (err instanceof WrittenReviewError) return { message: err.message, fieldErrors: { body: [err.message] }, values }
    if (err instanceof CampsiteGoneError) return { message: "Bu kamp alanı artık yayında değil; sayfayı yenile.", values }
    console.error("[saveReviewAction]", err)
    return { message: GENERIC_ERROR, values }
  }
  // Yalnızca puan yorum listesinde görünmez: güncellenen ortalamaya götür.
  redirect(`/kamp/${camp.slug}?yorum=1#${parsed.data.body ? "yorum-baslik" : "puan-baslik"}`)
}

export async function deleteReviewAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const slug = str(formData, "slug")
  const session = await auth()
  const user = toAuthzUser(session?.user)
  if (!user) return { message: "Giriş yapmalısın." }
  const camp = await findCampsite(slug)
  if (!camp) return { message: "Bu kamp alanı bulunamadı." }
  try {
    const own = await prisma.review.findUnique({
      where: { campsiteId_authorId: { campsiteId: camp.id, authorId: user.id } },
      select: { id: true },
    })
    if (!own) return { message: "Silinecek bir yorumun yok." }
    if (!can(user, "review.delete", { ownerId: user.id })) return { message: "Bu işlem için yetkin yok." }
    const rl = await enforceRateLimit("review:edit", user.id)
    if (!rl.ok) return { message: rl.message }
    await deleteReview(own.id)
    updateTag(campsiteTag(camp.slug))
    updateTag(userTag(user.id))
  } catch (err) {
    console.error("[deleteReviewAction]", err)
    return { message: GENERIC_ERROR }
  }
  redirect(`/kamp/${camp.slug}?yorum=silindi#yorum-baslik`)
}
