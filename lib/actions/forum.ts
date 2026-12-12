"use server"

import { redirect } from "next/navigation"
import { revalidateTag, updateTag } from "next/cache"

import { auth } from "@/auth"
import { can, isModerator, type AuthzUser } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { prisma } from "@/lib/db"
import { getEnv } from "@/lib/env"
import { forgetForumGate } from "@/lib/forum-gate"
import { enforceRateLimit } from "@/lib/rate-limit"
import { campsiteTag } from "@/lib/services/campsites"
import { userTag } from "@/lib/services/profile"
import {
  createPost,
  createTopic,
  deletePost,
  editPost,
  findCategoryBySlug,
  findPublishedCampsiteBySlug,
  findPublishedPost,
  findPublishedTopic,
  FirstPostHasRepliesError,
  forumTags,
  PostUnavailableError,
  FORUM_PAGE_SIZE,
  InvalidQuoteError,
  SelfLikeError,
  setLike,
  setSubscription,
  setTopicFlag,
  topicWriteTags,
  TopicLockedError,
  TopicUnavailableError,
  type CreatedTopic,
  type TopicRef,
} from "@/lib/services/forum"
import { PostPhotoError } from "@/lib/services/forum-photos"
import {
  bodySchema,
  createPostSchema,
  createTopicSchema,
  editPostSchema,
  FIRST_POST_BODY_MIN,
  onSchema,
  postIdSchema,
  topicFlagSchema,
  topicIdSchema,
} from "@/lib/validation/forum"
import { containsLinkStrict as containsLink } from "@/lib/validation/links"
import type { ActionState } from "./types"

const GENERIC_ERROR = "Bir şeyler ters gitti. Lütfen daha sonra tekrar dene."
const LINK_ERROR = "Yeni üyelerin iletilerinde bağlantı olamaz. Birkaç katkı sonra bu sınır kalkar."
const LOCKED_ERROR = "Bu konu kilitli; yeni ileti yazılamaz."

function str(fd: FormData, key: string): string {
  const v = fd.get(key)
  return typeof v === "string" ? v : ""
}

const photoIdsOf = (fd: FormData): string[] => [...new Set(fd.getAll("photoIds").filter((v): v is string => typeof v === "string" && v !== ""))]

async function currentUser(): Promise<AuthzUser | null> {
  return toAuthzUser((await auth())?.user)
}

/** Yeni üye (kayıt yoksa da yeni üye sayılır) gövdesinde bağlantı yazamaz. */
async function linkBlocked(userId: string, ...texts: string[]): Promise<boolean> {
  if (!texts.some((t) => containsLink(t))) return false
  const dbUser = await prisma.user.findUnique({ where: { id: userId }, select: { approvedPostCount: true } })
  return (dbUser?.approvedPostCount ?? 0) < getEnv().NEW_USER_LINK_THRESHOLD
}

function fieldErrorsOf(issues: { path: PropertyKey[]; message: string }[]): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const i of issues) (out[String(i.path[0] ?? "_form")] ??= []).push(i.message)
  return out
}

/** Konu/ileti yazımından sonra ilgili önbellekleri hemen tazeler (yazan kişi değişikliği görmeli). */
function refreshTopic(topic: Pick<TopicRef, "id" | "categorySlug" | "campsiteSlug">) {
  for (const tag of topicWriteTags(topic)) updateTag(tag)
  if (topic.campsiteSlug) updateTag(campsiteTag(topic.campsiteSlug))
}

export async function createTopicAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = { categorySlug: str(formData, "categorySlug"), title: str(formData, "title"), body: str(formData, "body"), campsiteSlug: str(formData, "campsiteSlug") }
  const user = await currentUser()
  if (!user) return { message: "Konu açmak için giriş yapmalısın.", values }
  if (!can(user, "forum.topic.create")) return { message: "Konu açabilmek için e-postanı doğrulamış olmalısın.", values }

  const parsed = createTopicSchema.safeParse({ ...values, photoIds: photoIdsOf(formData) })
  if (!parsed.success) {
    const fieldErrors = fieldErrorsOf(parsed.error.issues)
    if (fieldErrors.categorySlug) return { message: "Kategori bulunamadı.", values }
    return { fieldErrors, values }
  }

  let created: CreatedTopic
  let campsiteSlug: string | null = null
  try {
    const category = await findCategoryBySlug(parsed.data.categorySlug)
    if (!category) return { message: "Kategori bulunamadı.", values }
    let campsiteId: string | null = null
    if (parsed.data.campsiteSlug) {
      const campsite = await findPublishedCampsiteBySlug(parsed.data.campsiteSlug)
      if (!campsite) return { message: "Etiketlenen kamp alanı bulunamadı.", values }
      campsiteId = campsite.id
      campsiteSlug = campsite.slug
    }
    if (await linkBlocked(user.id, parsed.data.body, parsed.data.title)) return { fieldErrors: { body: [LINK_ERROR] }, values }
    const rl = await enforceRateLimit("forum:topic", user.id)
    if (!rl.ok) return { message: rl.message, values }
    created = await createTopic(user.id, { category, title: parsed.data.title, body: parsed.data.body, campsiteId, photoIds: parsed.data.photoIds })
    updateTag(forumTags.index)
    updateTag(forumTags.category(created.categorySlug))
    updateTag(forumTags.topic(created.topicId))
    if (campsiteSlug) updateTag(campsiteTag(campsiteSlug))
    updateTag(userTag(user.id)) // profil: son konular, sayaç, rozet
    forgetForumGate(created.categorySlug, created.slug)
    forgetForumGate(created.categorySlug, null)
  } catch (err) {
    if (err instanceof PostPhotoError) return { fieldErrors: { photoIds: [err.message] }, values }
    console.error("[createTopicAction]", err)
    return { message: GENERIC_ERROR, values }
  }
  redirect(`/forum/${created.categorySlug}/${created.slug}`)
}

/**
 * Başarıda yazılan iletinin bulunduğu sayfaya (son sayfa) `#g-<id>` çapasıyla yönlendirir;
 * hata durumunda `ActionState` döner.
 */
export async function createPostAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = { topicId: str(formData, "topicId"), body: str(formData, "body"), quotedPostId: str(formData, "quotedPostId") }
  const user = await currentUser()
  if (!user) return { message: "Yanıt yazmak için giriş yapmalısın.", values }
  if (!can(user, "forum.post.create")) return { message: "Yanıt yazabilmek için e-postanı doğrulamış olmalısın.", values }

  const parsed = createPostSchema.safeParse({ ...values, photoIds: photoIdsOf(formData) })
  if (!parsed.success) {
    const fieldErrors = fieldErrorsOf(parsed.error.issues)
    if (fieldErrors.topicId) return { message: "Konu bulunamadı.", values }
    return { fieldErrors, values }
  }

  let target: string
  try {
    const topic = await findPublishedTopic(parsed.data.topicId)
    if (!topic) return { message: "Konu bulunamadı.", values }
    if (!can(user, "forum.post.create", { topicLocked: topic.locked })) return { message: LOCKED_ERROR, values }
    if (await linkBlocked(user.id, parsed.data.body)) return { fieldErrors: { body: [LINK_ERROR] }, values }
    const rl = await enforceRateLimit("forum:post", user.id)
    if (!rl.ok) return { message: rl.message, values }
    const res = await createPost(user.id, { topicId: topic.id, body: parsed.data.body, quotedPostId: parsed.data.quotedPostId, photoIds: parsed.data.photoIds, allowLocked: isModerator(user) })
    refreshTopic(res.topic)
    updateTag(userTag(user.id))
    const page = Math.max(Math.ceil(res.postCount / FORUM_PAGE_SIZE), 1)
    target = `/forum/${res.topic.categorySlug}/${res.topic.slug}${page > 1 ? `?sayfa=${page}` : ""}#g-${res.postId}`
  } catch (err) {
    if (err instanceof TopicLockedError) return { message: LOCKED_ERROR, values }
    if (err instanceof TopicUnavailableError) return { message: "Konu bulunamadı.", values }
    if (err instanceof InvalidQuoteError) return { message: "Alıntılanan ileti bulunamadı ya da kaldırılmış.", values }
    if (err instanceof PostPhotoError) return { fieldErrors: { photoIds: [err.message] }, values }
    console.error("[createPostAction]", err)
    return { message: GENERIC_ERROR, values }
  }
  redirect(target)
}

export async function editPostAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = { postId: str(formData, "postId"), body: str(formData, "body"), title: str(formData, "title") }
  const user = await currentUser()
  if (!user) return { message: "Giriş yapmalısın.", values }

  const parsed = editPostSchema.safeParse({ ...values, photoIds: formData.has("photosManaged") ? photoIdsOf(formData) : undefined })
  if (!parsed.success) {
    const fieldErrors = fieldErrorsOf(parsed.error.issues)
    if (fieldErrors.postId) return { message: "İleti bulunamadı.", values }
    return { fieldErrors, values }
  }

  try {
    const post = await findPublishedPost(parsed.data.postId)
    if (!post) return { message: "İleti bulunamadı.", values }
    if (!can(user, "forum.post.edit", { ownerId: post.authorId })) return { message: "Bu işlem için yetkin yok.", values }
    if (post.isFirstPost) {
      const first = bodySchema(FIRST_POST_BODY_MIN, "İlk ileti").safeParse(parsed.data.body)
      if (!first.success) return { fieldErrors: { body: first.error.issues.map((i) => i.message) }, values }
    }
    if (await linkBlocked(user.id, parsed.data.body, parsed.data.title ?? "")) return { fieldErrors: { body: [LINK_ERROR] }, values }
    const rl = await enforceRateLimit("forum:post", user.id)
    if (!rl.ok) return { message: rl.message, values }
    await editPost(post, { body: parsed.data.body, title: post.isFirstPost ? parsed.data.title : undefined, photoIds: parsed.data.photoIds })
    refreshTopic(post.topic)
    updateTag(userTag(user.id))
    return { ok: true }
  } catch (err) {
    if (err instanceof PostUnavailableError) return { message: "İleti bulunamadı.", values }
    if (err instanceof PostPhotoError) return { fieldErrors: { photoIds: [err.message] }, values }
    console.error("[editPostAction]", err)
    return { message: GENERIC_ERROR, values }
  }
}

export async function deletePostAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await currentUser()
  if (!user) return { message: "Giriş yapmalısın." }
  const parsed = postIdSchema.safeParse({ postId: str(formData, "postId") })
  if (!parsed.success) return { message: "İleti bulunamadı." }

  let topicDeletedCategory: string | null = null
  try {
    const post = await findPublishedPost(parsed.data.postId)
    if (!post) return { message: "İleti bulunamadı." }
    if (!can(user, "forum.post.delete", { ownerId: post.authorId })) return { message: "Bu işlem için yetkin yok." }
    const rl = await enforceRateLimit("forum:mod", user.id)
    if (!rl.ok) return { message: rl.message }
    const res = await deletePost(post, { id: user.id, isModerator: isModerator(user) })
    refreshTopic(post.topic)
    updateTag(userTag(post.authorId))
    if (res.topicDeleted) {
      topicDeletedCategory = post.topic.categorySlug
      forgetForumGate(post.topic.categorySlug, post.topic.slug)
    }
  } catch (err) {
    if (err instanceof FirstPostHasRepliesError) return { message: "Yanıt almış bir konuyu silemezsin. Yanıtlar kalkınca silebilirsin; gerekirse şikâyet et." }
    console.error("[deletePostAction]", err)
    return { message: GENERIC_ERROR }
  }
  if (topicDeletedCategory) redirect(`/forum/${topicDeletedCategory}`)
  return { ok: true }
}

export async function toggleLikeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = postIdSchema.extend({ on: onSchema }).safeParse({ postId: str(formData, "postId"), on: str(formData, "on") })
  if (!parsed.success) return { message: "İleti bulunamadı." }
  const user = await currentUser()
  if (!user) return { message: "Beğenmek için giriş yapmalısın." }
  if (!can(user, "forum.like")) return { message: "Beğenebilmek için e-postanı doğrulamış olmalısın." }
  try {
    const post = await findPublishedPost(parsed.data.postId)
    if (!post) return { message: "İleti bulunamadı." }
    const rl = await enforceRateLimit("forum:like", user.id)
    if (!rl.ok) return { message: rl.message }
    await setLike(user.id, post, parsed.data.on)
    revalidateTag(forumTags.topic(post.topicId), "max")
    return { ok: true }
  } catch (err) {
    if (err instanceof SelfLikeError) return { message: "Kendi iletini beğenemezsin." }
    console.error("[toggleLikeAction]", err)
    return { message: GENERIC_ERROR }
  }
}

export async function toggleSubscriptionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = topicIdSchema.extend({ on: onSchema }).safeParse({ topicId: str(formData, "topicId"), on: str(formData, "on") })
  if (!parsed.success) return { message: "Konu bulunamadı." }
  const user = await currentUser()
  if (!user) return { message: "Konuyu takip etmek için giriş yapmalısın." }
  if (!can(user, "forum.like")) return { message: "Takip edebilmek için e-postanı doğrulamış olmalısın." }
  try {
    const topic = await findPublishedTopic(parsed.data.topicId)
    if (!topic) return { message: "Konu bulunamadı." }
    const rl = await enforceRateLimit("forum:like", user.id)
    if (!rl.ok) return { message: rl.message }
    await setSubscription(user.id, topic.id, parsed.data.on)
    return { ok: true }
  } catch (err) {
    console.error("[toggleSubscriptionAction]", err)
    return { message: GENERIC_ERROR }
  }
}

export async function setTopicFlagAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = topicFlagSchema.safeParse({ topicId: str(formData, "topicId"), flag: str(formData, "flag"), on: str(formData, "on") })
  if (!parsed.success) return { message: "Konu bulunamadı." }
  const user = await currentUser()
  if (!user) return { message: "Giriş yapmalısın." }
  if (!can(user, parsed.data.flag === "pinned" ? "topic.pin" : "topic.lock")) return { message: "Bu işlem için yetkin yok." }
  try {
    const topic = await findPublishedTopic(parsed.data.topicId)
    if (!topic) return { message: "Konu bulunamadı." }
    const rl = await enforceRateLimit("forum:mod", user.id)
    if (!rl.ok) return { message: rl.message }
    await setTopicFlag(user.id, topic.id, parsed.data.flag, parsed.data.on)
    refreshTopic(topic)
    return { ok: true }
  } catch (err) {
    if (err instanceof TopicUnavailableError) return { message: "Konu bulunamadı." }
    console.error("[setTopicFlagAction]", err)
    return { message: GENERIC_ERROR }
  }
}
