"use server"

import { refresh, updateTag } from "next/cache"

import { can, ForbiddenError } from "@/lib/authz"
import { forgetBlogGate } from "@/lib/page-gate"
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit"
import { getLiveActor } from "@/lib/services/admin/actor"
import { BlogConflictError, BlogInputError, BlogNotFoundError, deleteBlogPost, saveBlogPost, type SaveBlogResult } from "@/lib/services/blog"
import { blogIdSchema, blogPostSchema, type BlogPostInput } from "@/lib/validation/blog"
import type { ActionState } from "./types"

/** Blog yönetimi (yalnızca admin). Sıra lib/actions/admin.ts ile aynı: canlı kullanıcı, yetki, hız sınırı, Zod, servis, `updateTag`. */

export type SaveBlogState = { ok: true; message: string; post: Omit<SaveBlogResult, "tags"> } | { ok: false; message: string; fieldErrors?: Record<string, string[]> }

const FIX = "Kaydedilmedi. İşaretli alanları düzelt."

async function gate() {
  const actor = await getLiveActor()
  if (!actor || !can(actor, "site.content.edit")) return { error: "Bu işlem için yetkin yok." }
  const rl = await enforceRateLimit("admin:action", actor.id)
  return rl.ok ? { actor } : { error: rl.message }
}

function errorMessage(err: unknown): string {
  if (err instanceof ForbiddenError) return "Bu işlem için yetkin yok."
  if (err instanceof BlogNotFoundError) return "Yazı bulunamadı; silinmiş olabilir."
  if (err instanceof BlogConflictError) return "Sen düzenlerken yazı başka bir yerden kaydedildi. Metnini kopyalayıp sayfayı yenile."
  console.error("[blog action]", err)
  return "Bir şeyler ters gitti. Lütfen daha sonra tekrar dene."
}

export async function saveBlogPostAction(input: { id: string | null; baseUpdatedAt: string | null; status: "DRAFT" | "PUBLISHED"; data: BlogPostInput }): Promise<SaveBlogState> {
  const g = await gate()
  if (!g.actor) return { ok: false, message: g.error }
  const parsed = blogPostSchema.safeParse(input?.data)
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const i of parsed.error.issues) (fieldErrors[String(i.path[0] ?? "title")] ??= []).push(i.message)
    return { ok: false, message: FIX, fieldErrors }
  }
  const id = input.id === null ? null : blogIdSchema.safeParse(input.id).data
  if (id === undefined || (input.status !== "DRAFT" && input.status !== "PUBLISHED")) return { ok: false, message: "Geçersiz istek." }
  try {
    const { tags, ...post } = await saveBlogPost(g.actor, { id, status: input.status, baseUpdatedAt: typeof input.baseUpdatedAt === "string" ? input.baseUpdatedAt : null, data: parsed.data, ip: await getClientIp() })
    tags.forEach((t) => updateTag(t))
    forgetBlogGate()
    return { ok: true, message: post.status === "PUBLISHED" ? "Yazı yayında." : "Taslak kaydedildi.", post }
  } catch (err) {
    if (err instanceof BlogInputError) return { ok: false, message: FIX, fieldErrors: err.fieldErrors }
    return { ok: false, message: errorMessage(err) }
  }
}

/** Form alanı: `id` */
export async function deleteBlogPostAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const g = await gate()
  if (!g.actor) return { ok: false, message: g.error }
  const id = blogIdSchema.safeParse(fd.get("id"))
  if (!id.success) return { ok: false, message: "Geçersiz istek." }
  try {
    for (const t of await deleteBlogPost(g.actor, id.data, await getClientIp())) updateTag(t)
    forgetBlogGate()
    // Taslakta yenilenecek etiket yok; yönetim listesi yine de güncellensin
    refresh()
    return { ok: true, message: "Yazı silindi." }
  } catch (err) {
    return { ok: false, message: errorMessage(err) }
  }
}
