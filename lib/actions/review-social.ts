"use server"

import { revalidateTag, updateTag } from "next/cache"

import { auth } from "@/auth"
import { can } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { prisma } from "@/lib/db"
import { getEnv } from "@/lib/env"
import { enforceRateLimit } from "@/lib/rate-limit"
import { campsiteTag } from "@/lib/services/campsites"
import {
  createReply,
  createReport,
  deleteReply,
  findPublishedReply,
  findPublishedReview,
  reportTargetAuthor,
  SelfVoteError,
  setHelpful,
} from "@/lib/services/review-social"
import { containsLinkStrict as containsLink } from "@/lib/validation/links"
import { replySchema, reportSchema } from "@/lib/validation/social"
import type { ActionState } from "./types"

const GENERIC_ERROR = "Bir şeyler ters gitti. Lütfen daha sonra tekrar dene."
const ID_RE = /^[a-z0-9]{10,40}$/

function str(fd: FormData, key: string): string {
  const v = fd.get(key)
  return typeof v === "string" ? v : ""
}

async function currentUser() {
  return toAuthzUser((await auth())?.user)
}

export async function toggleHelpfulAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const reviewId = str(formData, "reviewId")
  const on = str(formData, "on") === "1"
  if (!ID_RE.test(reviewId)) return { message: "Yorum bulunamadı." }
  const user = await currentUser()
  if (!user) return { message: "Oy vermek için giriş yapmalısın." }
  if (!can(user, "review.vote")) return { message: "Oy verebilmek için e-postanı doğrulamış olmalısın." }
  try {
    const review = await findPublishedReview(reviewId)
    if (!review) return { message: "Yorum bulunamadı." }
    const rl = await enforceRateLimit("review:vote", user.id)
    if (!rl.ok) return { message: rl.message }
    await setHelpful(user.id, review, on)
    revalidateTag(campsiteTag(review.slug), "max")
    return { ok: true }
  } catch (err) {
    if (err instanceof SelfVoteError) return { message: "Kendi yorumuna oy veremezsin." }
    console.error("[toggleHelpfulAction]", err)
    return { message: GENERIC_ERROR }
  }
}

export async function replyAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const reviewId = str(formData, "reviewId")
  const values = { body: str(formData, "body") }
  if (!ID_RE.test(reviewId)) return { message: "Yorum bulunamadı.", values }
  const user = await currentUser()
  if (!user) return { message: "Yanıt yazmak için giriş yapmalısın.", values }
  if (!can(user, "review.reply")) return { message: "Yanıt yazabilmek için e-postanı doğrulamış olmalısın.", values }

  const parsed = replySchema.safeParse(values)
  if (!parsed.success) return { fieldErrors: { body: parsed.error.issues.map((i) => i.message) }, values }

  try {
    const review = await findPublishedReview(reviewId)
    if (!review) return { message: "Yorum bulunamadı.", values }
    const dbUser = await prisma.user.findUnique({ where: { id: user.id }, select: { approvedPostCount: true } })
    // Kayıt bulunamazsa yeni üye say (kuralı atlama)
    const isNewUser = (dbUser?.approvedPostCount ?? 0) < getEnv().NEW_USER_LINK_THRESHOLD
    if (isNewUser && containsLink(parsed.data.body)) {
      return { fieldErrors: { body: ["Yeni üyelerin yanıtlarında bağlantı olamaz. Birkaç katkı sonra bu sınır kalkar."] }, values }
    }
    const rl = await enforceRateLimit("review:reply", user.id)
    if (!rl.ok) return { message: rl.message, values }
    await createReply(user.id, review, parsed.data.body)
    // Yazan kişi yanıtını hemen görmeli (read-your-own-writes)
    updateTag(campsiteTag(review.slug))
    return { ok: true }
  } catch (err) {
    console.error("[replyAction]", err)
    return { message: GENERIC_ERROR, values }
  }
}

export async function deleteReplyAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const replyId = str(formData, "replyId")
  if (!ID_RE.test(replyId)) return { message: "Yanıt bulunamadı." }
  const user = await currentUser()
  if (!user) return { message: "Giriş yapmalısın." }
  try {
    const reply = await findPublishedReply(replyId)
    if (!reply) return { message: "Yanıt bulunamadı." }
    // Yanıtlar için ayrı eylem yok: yorum silme kuralı (sahibi ya da moderatör) uygulanır
    if (!can(user, "review.delete", { ownerId: reply.authorId })) return { message: "Bu işlem için yetkin yok." }
    const rl = await enforceRateLimit("review:edit", user.id)
    if (!rl.ok) return { message: rl.message }
    await deleteReply(reply, user.id)
    updateTag(campsiteTag(reply.slug))
    return { ok: true }
  } catch (err) {
    console.error("[deleteReplyAction]", err)
    return { message: GENERIC_ERROR }
  }
}

export async function reportAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = { reason: str(formData, "reason"), note: str(formData, "note") }
  const user = await currentUser()
  if (!user) return { message: "Şikâyet etmek için giriş yapmalısın.", values }
  if (!can(user, "report.create")) return { message: "Şikâyet edebilmek için e-postanı doğrulamış olmalısın.", values }

  const parsed = reportSchema.safeParse({
    targetType: str(formData, "targetType"),
    targetId: str(formData, "targetId"),
    reason: values.reason,
    note: values.note || undefined,
  })
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const i of parsed.error.issues) (fieldErrors[String(i.path[0] ?? "_form")] ??= []).push(i.message)
    if (fieldErrors.targetType || fieldErrors.targetId) return { message: "Şikâyet edilen içerik bulunamadı.", values }
    return { fieldErrors, values }
  }

  try {
    const targetAuthor = await reportTargetAuthor(parsed.data)
    if (!targetAuthor) return { message: "Şikâyet edilen içerik bulunamadı.", values }
    if (targetAuthor === user.id) return { message: "Kendi içeriğini şikâyet edemezsin; düzenleyebilir ya da silebilirsin.", values }
    const rl = await enforceRateLimit("report:create", user.id)
    if (!rl.ok) return { message: rl.message, values }
    const result = await createReport(user.id, parsed.data)
    return { ok: true, message: result === "duplicate" ? "Bu içerik için açık bir şikâyetin zaten var; moderatörler inceleyecek." : "Teşekkürler, şikâyetin moderatörlere iletildi." }
  } catch (err) {
    console.error("[reportAction]", err)
    return { message: GENERIC_ERROR, values }
  }
}
