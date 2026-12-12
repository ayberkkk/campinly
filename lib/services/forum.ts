import "server-only"
import { cacheLife, cacheTag } from "next/cache"
import { avatarUrl } from "@/lib/ui/avatar"
import { degradeCache } from "@/lib/cache/read-fallback"
import { prisma } from "@/lib/db"
import { Prisma } from "@/lib/generated/prisma/client"
import { evaluateBadges } from "@/lib/services/badges"
import { notifyUsers } from "@/lib/services/notifications"
import { DELETED_AUTHOR, isDeletedAuthorUsername } from "@/lib/content/deleted-author"
import { attachPostPhotos, deletePhotoObjects, listOwnPostPhotos, markPostPhotosDeleted, POST_PHOTO_SELECT, syncPostPhotos, toPostPhoto, type OwnPostPhoto, type PostPhoto } from "@/lib/services/forum-photos"
import { PLACES_TAG } from "@/lib/seo/tags"
import { foldTr } from "@/lib/services/campsite-filters"
import { slugify } from "@/lib/slug"
import type { TopicFlag } from "@/lib/validation/forum"

/**
 * Forum servisleri (aşama d). Yetki (can()) ve hız sınırı action katmanında; burada veri tutarlılığı.
 * Okuma servisleri `"use cache"` ile önbelleğe alınır (etiketler: forum:index, forum:cat:<slug>, forum:topic:<id>);
 * kişiye özel durum (beğeni/takip) önbelleğe GİRMEZ: `getViewerForumState`.
 * Tarihler ISO string döner.
 */

export const FORUM_PAGE_SIZE = 20
const EXCERPT_LEN = 200
/** Liste kartlarındaki konu özeti uzunluğu. */
const LIST_EXCERPT_LEN = 150
/** Arama: en çok bu kadar sözcük aranır (sorgu maliyetini sınırlar). */
const SEARCH_MAX_TERMS = 5
export { DELETED_AUTHOR, isDeletedAuthorUsername }

export const forumTags = {
  index: "forum:index",
  category: (categorySlug: string) => `forum:cat:${categorySlug}`,
  topic: (topicId: string) => `forum:topic:${topicId}`,
} as const

// ---------------------------------------------------------------------------
// Türler (docs/STAGE-D-CONTRACT.md)
// ---------------------------------------------------------------------------

export type ForumAuthor = { username: string; displayName: string; image: string | null }
export type ForumCategoryItem = {
  id: string
  slug: string
  name: string
  description: string
  topicCount: number
  lastTopic: { title: string; slug: string; lastPostAt: string } | null
}
export type ForumTopicListItem = {
  id: string
  slug: string
  title: string
  categorySlug: string
  categoryName: string
  author: ForumAuthor
  pinned: boolean
  locked: boolean
  postCount: number
  replyCount: number
  lastPostAt: string
  createdAt: string
  /** Yayındaki, ili bilinen kamp; yoksa null. */
  campsite: { slug: string; name: string; province: { slug: string; name: string } } | null
  /** Yayındaki ilk iletinin düz metin özeti (~150 karakter); yoksa "". */
  excerpt: string
  /** İlk iletinin yayındaki fotoğrafları: küçük görsel ve toplam; yoksa null. */
  cover: { thumbUrl: string; count: number } | null
}
export type ForumPostItem = {
  id: string
  /** Yalnızca sunucu bileşenlerinde kullanılır; istemciye geçirme. */
  authorId: string
  author: ForumAuthor
  body: string
  isFirstPost: boolean
  likeCount: number
  editedAt: string | null
  createdAt: string
  /** Yalnızca yayındaki fotoğraflar (onay bekleyenler: `listOwnPostPhotos`). */
  photos: PostPhoto[]
  quoted: { id: string; author: ForumAuthor; excerpt: string } | { id: string; removed: true } | null
}
export type ForumTopicPage = {
  topic: ForumTopicListItem
  posts: ForumPostItem[]
  /** Etkin sayfa: istenen sayfa son sayfayı aşıyorsa son sayfaya indirilir. */
  page: number
  pageSize: number
  totalPosts: number
  /** Yayındaki ilk ileti; hangi sayfa istenirse istensin gelir (JSON-LD ve konu gövdesi için). */
  firstPost: { id: string; body: string; editedAt: string | null; likeCount: number; photos: PostPhoto[] } | null
}

// ---------------------------------------------------------------------------
// Eşlemeler
// ---------------------------------------------------------------------------

type AuthorRow = { username: string; displayName: string; image: string | null; avatarKey: string | null; status: string }
const AUTHOR_SELECT = { username: true, displayName: true, image: true, avatarKey: true, status: true } as const

function authorOf(a: AuthorRow): ForumAuthor {
  if (a.status === "DELETED") return { ...DELETED_AUTHOR }
  return { username: a.username, displayName: a.displayName, image: avatarUrl(a) }
}

const PUBLISHED_PHOTOS = { where: { status: "PUBLISHED" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: POST_PHOTO_SELECT } satisfies Prisma.ForumPost$photosArgs

const TOPIC_LIST_SELECT = {
  id: true,
  slug: true,
  title: true,
  pinned: true,
  locked: true,
  postCount: true,
  lastPostAt: true,
  createdAt: true,
  authorId: true,
  categoryId: true,
  category: { select: { slug: true, name: true } },
  author: { select: AUTHOR_SELECT },
  campsite: { select: { slug: true, name: true, status: true, province: { select: { slug: true, name: true } } } },
  // İlk ileti özeti için aynı sorguya katılır (N+1 yok).
  posts: { where: { isFirstPost: true, status: "PUBLISHED" }, take: 1, select: { body: true, photos: PUBLISHED_PHOTOS } },
} satisfies Prisma.ForumTopicSelect

type TopicRow = Prisma.ForumTopicGetPayload<{ select: typeof TOPIC_LIST_SELECT }>

function toTopicItem(t: TopicRow): ForumTopicListItem & { authorId: string; categoryId: string } {
  return {
    id: t.id,
    slug: t.slug,
    title: t.title,
    categorySlug: t.category.slug,
    categoryName: t.category.name,
    author: authorOf(t.author),
    authorId: t.authorId,
    categoryId: t.categoryId,
    pinned: t.pinned,
    locked: t.locked,
    postCount: t.postCount,
    replyCount: Math.max(t.postCount - 1, 0),
    lastPostAt: t.lastPostAt.toISOString(),
    createdAt: t.createdAt.toISOString(),
    campsite:
      t.campsite && t.campsite.status === "PUBLISHED" && t.campsite.province
        ? { slug: t.campsite.slug, name: t.campsite.name, province: { slug: t.campsite.province.slug, name: t.campsite.province.name } }
        : null,
    excerpt: t.posts[0] ? plainExcerpt(t.posts[0].body, LIST_EXCERPT_LEN) : "",
    cover: t.posts[0]?.photos[0] ? { thumbUrl: toPostPhoto(t.posts[0].photos[0]).thumbUrl, count: t.posts[0].photos.length } : null,
  }
}

/** Liste öğelerinde yazar kimliği ve kategori kimliği dışarı verilmez. */
function toListItem(t: TopicRow): ForumTopicListItem {
  const { authorId: _a, categoryId: _c, ...rest } = toTopicItem(t)
  void _a
  void _c
  return rest
}

/** Markdown gövdesinden düz metin özeti (alıntı kutusu için). */
export function plainExcerpt(markdown: string, max = EXCERPT_LEN): string {
  const text = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_`~|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text
}

// ---------------------------------------------------------------------------
// Okuma (önbelleksiz yükleyiciler + önbellekli sarmalayıcılar)
// ---------------------------------------------------------------------------

export async function loadCategories(): Promise<ForumCategoryItem[]> {
  const rows = await prisma.forumCategory.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      _count: { select: { topics: { where: { status: "PUBLISHED" } } } },
      topics: { where: { status: "PUBLISHED" }, orderBy: { lastPostAt: "desc" }, take: 1, select: { title: true, slug: true, lastPostAt: true } },
    },
  })
  return rows.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    description: c.description,
    topicCount: c._count.topics,
    lastTopic: c.topics[0] ? { title: c.topics[0].title, slug: c.topics[0].slug, lastPostAt: c.topics[0].lastPostAt.toISOString() } : null,
  }))
}

export async function loadLatestTopics(limit = 10): Promise<ForumTopicListItem[]> {
  const take = Math.min(Math.max(Math.trunc(limit) || 10, 1), 50)
  const rows = await prisma.forumTopic.findMany({
    where: { status: "PUBLISHED" },
    orderBy: [{ lastPostAt: "desc" }, { id: "desc" }],
    take,
    select: TOPIC_LIST_SELECT,
  })
  return rows.map(toListItem)
}

/** Yanıtsız konular: yayında, kilitsiz, sabitlenmemiş, yanıtı yok; en yeni önce. */
export async function loadUnansweredTopics(limit = 5): Promise<ForumTopicListItem[]> {
  const take = Math.min(Math.max(Math.trunc(limit) || 5, 1), 50)
  const rows = await prisma.forumTopic.findMany({
    where: { status: "PUBLISHED", locked: false, pinned: false, postCount: { lte: 1 } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
    select: TOPIC_LIST_SELECT,
  })
  return rows.map(toListItem)
}

/** Bir ildeki YAYINDAKİ kampa bağlı konular (il sayfasındaki "Forumda bu il" bölümü). */
export async function loadTopicsByProvince(provinceSlug: string, limit = 5): Promise<ForumTopicListItem[]> {
  const take = Math.min(Math.max(Math.trunc(limit) || 5, 1), 50)
  const rows = await prisma.forumTopic.findMany({
    where: { status: "PUBLISHED", campsite: { status: "PUBLISHED", province: { slug: provinceSlug } } },
    orderBy: [{ lastPostAt: "desc" }, { id: "desc" }],
    take,
    select: TOPIC_LIST_SELECT,
  })
  return rows.map(toListItem)
}

// SQL katlama: lib/services/campsites.ts'teki foldSql ile aynı eşleme (foldTr'nin SQL karşılığı).
const FOLD_FROM = "İIıÇçĞğÖöŞşÜüÂâÎîÛû"
const FOLD_TO = "iiiccggoossuuaaiiuu"
const foldSql = (col: string) => Prisma.raw(`lower(translate(${col}, '${FOLD_FROM}', '${FOLD_TO}'))`)
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`)

/**
 * Konu arama: başlık ya da yayındaki ileti gövdesi; her sözcük (en çok 5) başlıkta veya bir iletide geçmeli.
 * Yalnızca PUBLISHED konu/ileti. Tüm değerler parametre; LIKE joker karakterleri kaçışlı. Başlıkta eşleşenler önce.
 */
export async function loadSearchTopics(q: string, page: number): Promise<{ items: ForumTopicListItem[]; total: number; page: number; pageSize: number }> {
  const terms = foldTr(q)
    .split(" ")
    .filter(Boolean)
    .slice(0, SEARCH_MAX_TERMS)
    .map((t) => `%${likeEscape(t)}%`)
  if (terms.length === 0) return { items: [], total: 0, page: 1, pageSize: FORUM_PAGE_SIZE }
  const title = foldSql('t."title"')
  const body = foldSql('p."body"')
  const inTitle = Prisma.join(terms.map((l) => Prisma.sql`${title} LIKE ${l}`), " AND ")
  const matches = Prisma.join(
    terms.map((l) => Prisma.sql`(${title} LIKE ${l} OR EXISTS (SELECT 1 FROM "ForumPost" p WHERE p."topicId" = t."id" AND p."status" = 'PUBLISHED' AND ${body} LIKE ${l}))`),
    " AND ",
  )
  const where = Prisma.sql`t."status" = 'PUBLISHED' AND ${matches}`
  const [{ n }] = await prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM "ForumTopic" t WHERE ${where}`
  const total = Number(n)
  const lastPage = Math.max(Math.ceil(total / FORUM_PAGE_SIZE), 1)
  const p = Math.min(Math.max(Math.trunc(page) || 1, 1), lastPage)
  if (total === 0) return { items: [], total: 0, page: p, pageSize: FORUM_PAGE_SIZE }
  const ids = await prisma.$queryRaw<{ id: string }[]>`
    SELECT t."id" FROM "ForumTopic" t WHERE ${where}
    ORDER BY (${inTitle}) DESC, t."lastPostAt" DESC, t."id" DESC
    LIMIT ${FORUM_PAGE_SIZE} OFFSET ${(p - 1) * FORUM_PAGE_SIZE}`
  const rows = await prisma.forumTopic.findMany({ where: { id: { in: ids.map((r) => r.id) } }, select: TOPIC_LIST_SELECT })
  const byId = new Map(rows.map((r) => [r.id, r]))
  const items = ids.flatMap((r) => (byId.has(r.id) ? [toListItem(byId.get(r.id)!)] : []))
  return { items, total, page: p, pageSize: FORUM_PAGE_SIZE }
}

export async function loadCategory(slug: string): Promise<{ id: string; slug: string; name: string; description: string } | null> {
  return prisma.forumCategory.findUnique({ where: { slug }, select: { id: true, slug: true, name: true, description: true } })
}

export async function loadTopics(categorySlug: string, page: number): Promise<{ items: ForumTopicListItem[]; total: number; page: number; pageSize: number }> {
  const where = { status: "PUBLISHED" as const, category: { slug: categorySlug } }
  const total = await prisma.forumTopic.count({ where })
  const lastPage = Math.max(Math.ceil(total / FORUM_PAGE_SIZE), 1)
  const p = Math.min(Math.max(Math.trunc(page) || 1, 1), lastPage)
  const rows = await prisma.forumTopic.findMany({
    where,
    orderBy: [{ pinned: "desc" }, { lastPostAt: "desc" }, { id: "desc" }],
    skip: (p - 1) * FORUM_PAGE_SIZE,
    take: FORUM_PAGE_SIZE,
    select: TOPIC_LIST_SELECT,
  })
  return { items: rows.map(toListItem), total, page: p, pageSize: FORUM_PAGE_SIZE }
}

export async function loadTopicPage(categorySlug: string, topicSlug: string, page: number): Promise<ForumTopicPage | null> {
  const topicRow = await prisma.forumTopic.findFirst({
    where: { slug: topicSlug, status: "PUBLISHED", category: { slug: categorySlug } },
    select: TOPIC_LIST_SELECT,
  })
  if (!topicRow) return null
  const postWhere = { topicId: topicRow.id, status: "PUBLISHED" as const }
  const totalPosts = await prisma.forumPost.count({ where: postWhere })
  const lastPage = Math.max(Math.ceil(totalPosts / FORUM_PAGE_SIZE), 1)
  const p = Math.min(Math.max(Math.trunc(page) || 1, 1), lastPage)
  const rows = await prisma.forumPost.findMany({
    where: postWhere,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    skip: (p - 1) * FORUM_PAGE_SIZE,
    take: FORUM_PAGE_SIZE,
    select: {
      id: true,
      authorId: true,
      body: true,
      isFirstPost: true,
      likeCount: true,
      editedAt: true,
      createdAt: true,
      quotedPostId: true,
      photos: PUBLISHED_PHOTOS,
      author: { select: AUTHOR_SELECT },
      quotedPost: { select: { id: true, body: true, status: true, topicId: true, author: { select: AUTHOR_SELECT } } },
    },
  })
  const posts: ForumPostItem[] = rows.map((r) => {
    let quoted: ForumPostItem["quoted"] = null
    if (r.quotedPostId) {
      const q = r.quotedPost
      quoted =
        q && q.status === "PUBLISHED" && q.topicId === topicRow.id
          ? { id: q.id, author: authorOf(q.author), excerpt: plainExcerpt(q.body) }
          : { id: r.quotedPostId, removed: true }
    }
    return {
      id: r.id,
      authorId: r.authorId,
      author: authorOf(r.author),
      body: r.body,
      isFirstPost: r.isFirstPost,
      likeCount: r.likeCount,
      editedAt: r.editedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      photos: r.photos.map(toPostPhoto),
      quoted,
    }
  })
  // "Açıldı" tarihi: ilk (yayındaki) gönderinin tarihi; veri tutarsızsa bile doğru görünür.
  const first = await prisma.forumPost.findFirst({
    where: postWhere,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, body: true, editedAt: true, likeCount: true, createdAt: true, photos: PUBLISHED_PHOTOS },
  })
  const topic = toListItem(topicRow)
  if (first) topic.createdAt = first.createdAt.toISOString()
  const firstPost = first ? { id: first.id, body: first.body, editedAt: first.editedAt?.toISOString() ?? null, likeCount: first.likeCount, photos: first.photos.map(toPostPhoto) } : null
  return { topic, posts, page: p, pageSize: FORUM_PAGE_SIZE, totalPosts, firstPost }
}

export async function listCategories(): Promise<ForumCategoryItem[]> {
  "use cache"
  cacheTag(forumTags.index)
  try {
    const out = await loadCategories()
    cacheLife("minutes")
    return out
  } catch (err) {
    degradeCache("forum", err)
    return []
  }
}

export async function listLatestTopics(limit = 10): Promise<ForumTopicListItem[]> {
  "use cache"
  cacheTag(forumTags.index)
  try {
    const out = await loadLatestTopics(limit)
    cacheLife("minutes")
    return out
  } catch (err) {
    degradeCache("forum", err)
    return []
  }
}

/** Yanıtsız konular (forum yan paneli). Konu yazımlarında forum:index ile tazelenir. */
export async function listUnansweredTopics(limit = 5): Promise<ForumTopicListItem[]> {
  "use cache"
  cacheTag(forumTags.index)
  try {
    const out = await loadUnansweredTopics(limit)
    cacheLife("minutes")
    return out
  } catch (err) {
    degradeCache("forum", err)
    return []
  }
}

/** İl sayfası için. forum:index (konu yazımı) + places (kamp yayından kalkınca/ili değişince) etiketleriyle tazelenir. */
export async function listTopicsByProvince(provinceSlug: string, limit = 5): Promise<ForumTopicListItem[]> {
  "use cache"
  cacheTag(forumTags.index, PLACES_TAG)
  try {
    const out = await loadTopicsByProvince(provinceSlug, limit)
    cacheLife("minutes")
    return out
  } catch (err) {
    degradeCache("forum", err)
    return []
  }
}

/**
 * Önbelleksiz: sorgu uzayı sınırsız (her sorgu ayrı kayıt = bellek/şişme ve zehirleme riski); arama sayfası
 * istek başına dinamik, hız sınırı/`parseForumQuery` ile sınırlı. Hata fırlatır (çağıran sayfa karar verir).
 */
export async function searchTopics(q: string, page: number): Promise<{ items: ForumTopicListItem[]; total: number; page: number; pageSize: number }> {
  return loadSearchTopics(q, page)
}

export async function getCategory(slug: string): Promise<{ id: string; slug: string; name: string; description: string } | null> {
  "use cache"
  cacheLife("minutes")
  cacheTag(forumTags.index)
  return loadCategory(slug)
}

async function cachedTopics(categorySlug: string, page: number): Promise<{ items: ForumTopicListItem[]; total: number; page: number; pageSize: number }> {
  "use cache"
  cacheLife("minutes")
  cacheTag(forumTags.category(categorySlug))
  return loadTopics(categorySlug, page)
}

async function cachedTopicPage(categorySlug: string, topicSlug: string, page: number): Promise<ForumTopicPage | null> {
  "use cache"
  cacheLife("minutes")
  const result = await loadTopicPage(categorySlug, topicSlug, page)
  // Yalnızca "bulunamadı" sonucu kategori etiketini taşır (konu açılınca tazelensin); bulunan sayfa kendi etiketini.
  if (result) cacheTag(forumTags.topic(result.topic.id))
  else cacheTag(forumTags.category(categorySlug))
  return result
}

/**
 * Önbelleğe girmeden önce sayfa numarası sınırlanır (aralık dışı sayfalar için ayrı kayıt oluşmaz).
 * Dönen `page` etkin sayfadır; kanonik adres için bunu kullan.
 */
export async function listTopics(categorySlug: string, page: number): Promise<{ items: ForumTopicListItem[]; total: number; page: number; pageSize: number }> {
  let p = Math.max(Math.trunc(page) || 1, 1)
  if (p > 1) {
    const total = await prisma.forumTopic.count({ where: { status: "PUBLISHED", category: { slug: categorySlug } } })
    p = Math.min(p, Math.max(Math.ceil(total / FORUM_PAGE_SIZE), 1))
  }
  return cachedTopics(categorySlug, p)
}

export async function getTopicPage(categorySlug: string, topicSlug: string, page: number): Promise<ForumTopicPage | null> {
  let p = Math.max(Math.trunc(page) || 1, 1)
  if (p > 1) {
    const total = await prisma.forumPost.count({ where: { status: "PUBLISHED", topic: { slug: topicSlug, status: "PUBLISHED", category: { slug: categorySlug } } } })
    p = Math.min(p, Math.max(Math.ceil(total / FORUM_PAGE_SIZE), 1))
  }
  return cachedTopicPage(categorySlug, topicSlug, p)
}

/** Kişiye özel durum; önbelleksiz. */
export async function getViewerForumState(userId: string, topicId: string, postIds: string[]): Promise<{ liked: Set<string>; subscribed: boolean; ownPhotos: Map<string, OwnPostPhoto[]> }> {
  const [likes, sub, ownPhotos] = await Promise.all([
    postIds.length > 0 ? prisma.forumPostLike.findMany({ where: { userId, postId: { in: postIds } }, select: { postId: true } }) : Promise.resolve([]),
    prisma.topicSubscription.findUnique({ where: { topicId_userId: { topicId, userId } }, select: { userId: true } }),
    listOwnPostPhotos(userId, postIds),
  ])
  return { liked: new Set(likes.map((l) => l.postId)), subscribed: !!sub, ownPhotos }
}

export async function findPublishedCampsiteBySlug(slug: string): Promise<{ id: string; slug: string; name: string } | null> {
  return prisma.campsite.findFirst({ where: { slug, status: "PUBLISHED" }, select: { id: true, slug: true, name: true } })
}

// ---------------------------------------------------------------------------
// Yazma: referanslar
// ---------------------------------------------------------------------------

export type TopicRef = {
  id: string
  slug: string
  title: string
  authorId: string
  categoryId: string
  categorySlug: string
  locked: boolean
  campsiteSlug: string | null
}

const TOPIC_REF_SELECT = {
  id: true,
  slug: true,
  title: true,
  authorId: true,
  categoryId: true,
  locked: true,
  category: { select: { slug: true } },
  campsite: { select: { slug: true } },
} satisfies Prisma.ForumTopicSelect

function toTopicRef(t: Prisma.ForumTopicGetPayload<{ select: typeof TOPIC_REF_SELECT }>): TopicRef {
  return { id: t.id, slug: t.slug, title: t.title, authorId: t.authorId, categoryId: t.categoryId, categorySlug: t.category.slug, locked: t.locked, campsiteSlug: t.campsite?.slug ?? null }
}

/** Yalnızca YAYINDAKİ konu. */
export async function findPublishedTopic(topicId: string): Promise<TopicRef | null> {
  const t = await prisma.forumTopic.findFirst({ where: { id: topicId, status: "PUBLISHED" }, select: TOPIC_REF_SELECT })
  return t ? toTopicRef(t) : null
}

export type PostRef = { id: string; authorId: string; topicId: string; isFirstPost: boolean; topic: TopicRef }

/** Yalnızca YAYINDAKİ konudaki YAYINDAKİ ileti. */
export async function findPublishedPost(postId: string): Promise<PostRef | null> {
  const p = await prisma.forumPost.findFirst({
    where: { id: postId, status: "PUBLISHED", topic: { status: "PUBLISHED" } },
    select: { id: true, authorId: true, topicId: true, isFirstPost: true, topic: { select: TOPIC_REF_SELECT } },
  })
  return p ? { id: p.id, authorId: p.authorId, topicId: p.topicId, isFirstPost: p.isFirstPost, topic: toTopicRef(p.topic) } : null
}

export async function findCategoryBySlug(slug: string): Promise<{ id: string; slug: string; name: string } | null> {
  return prisma.forumCategory.findUnique({ where: { slug }, select: { id: true, slug: true, name: true } })
}

/** Bir yazma işleminden sonra tazelenmesi gereken önbellek etiketleri (kamp detayı: relatedTopics). */
export function topicWriteTags(topic: Pick<TopicRef, "id" | "categorySlug">): string[] {
  return [forumTags.index, forumTags.category(topic.categorySlug), forumTags.topic(topic.id)]
}

// ---------------------------------------------------------------------------
// Yazma: hatalar
// ---------------------------------------------------------------------------

export class TopicLockedError extends Error {}
export class TopicUnavailableError extends Error {}
export class PostUnavailableError extends Error {}
export class InvalidQuoteError extends Error {}
export class SelfLikeError extends Error {}
export class FirstPostHasRepliesError extends Error {}

type Tx = Prisma.TransactionClient

async function lockTopic(tx: Tx, topicId: string) {
  await tx.$queryRaw`SELECT "id" FROM "ForumTopic" WHERE "id" = ${topicId} FOR UPDATE`
}

/** postCount, lastPostAt, lastPostId'yi yayındaki iletilerden yeniden hesaplar (konu satırı kilitliyken çağır). */
export async function recomputeTopic(tx: Tx, topicId: string): Promise<number> {
  const [postCount, last] = await Promise.all([
    tx.forumPost.count({ where: { topicId, status: "PUBLISHED" } }),
    tx.forumPost.findFirst({ where: { topicId, status: "PUBLISHED" }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true, createdAt: true } }),
  ])
  await tx.forumTopic.update({
    where: { id: topicId },
    data: last ? { postCount, lastPostAt: last.createdAt, lastPostId: last.id } : { postCount },
  })
  return postCount
}

// ---------------------------------------------------------------------------
// Yazma: konu ve ileti
// ---------------------------------------------------------------------------

export async function uniqueTopicSlug(tx: Tx, categoryId: string, title: string): Promise<string> {
  const base = slugify(title) || "konu"
  const rows = await tx.forumTopic.findMany({ where: { categoryId, slug: { startsWith: base } }, select: { slug: true } })
  const taken = new Set(rows.map((r) => r.slug))
  if (!taken.has(base)) return base
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`
    if (!taken.has(candidate)) return candidate
  }
}

export type CreatedTopic = { topicId: string; postId: string; slug: string; categorySlug: string }

/** Konu + ilk ileti + otomatik takip tek işlemde. Eşzamanlı aynı başlıkta slug çakışırsa yeniden dener. */
export async function createTopic(
  userId: string,
  input: { category: { id: string; slug: string }; title: string; body: string; campsiteId?: string | null; photoIds?: string[] },
): Promise<CreatedTopic> {
  for (let attempt = 0; ; attempt++) {
    try {
      const created = await prisma.$transaction(async (tx) => {
        const slug = await uniqueTopicSlug(tx, input.category.id, input.title)
        const topic = await tx.forumTopic.create({
          data: { categoryId: input.category.id, authorId: userId, title: input.title, slug, campsiteId: input.campsiteId ?? null, postCount: 1 },
          select: { id: true },
        })
        const post = await tx.forumPost.create({ data: { topicId: topic.id, authorId: userId, body: input.body, isFirstPost: true }, select: { id: true, createdAt: true } })
        await attachPostPhotos(tx, { userId, postId: post.id, ids: input.photoIds ?? [] })
        await tx.forumTopic.update({ where: { id: topic.id }, data: { lastPostId: post.id, lastPostAt: post.createdAt } })
        await tx.topicSubscription.create({ data: { topicId: topic.id, userId } })
        return { topicId: topic.id, postId: post.id, slug, categorySlug: input.category.slug }
      })
      await evaluateBadges(userId) // hata vermez; kazanılan rozet için çağıran updateTag("user:<id>") yapar
      return created
    } catch (err) {
      if (attempt < 4 && err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") continue
      throw err
    }
  }
}

/**
 * Yanıt ekler. Konu satırı kilitlenir (sayaç tutarlılığı + kilit denetimi yarışı).
 * `allowLocked`: yalnızca moderatör kilitli konuya yazabilir (action katmanı belirler).
 * Bildirimler işlem tamamlandıktan SONRA (konu kilidi tutulmadan, 500'lük parçalarla) yazılır:
 * takipçilere TOPIC_REPLY (yazan hariç), alıntılanan yazara QUOTE (alıntılanan takipçiyse yalnızca QUOTE).
 * Yalnızca etkin hesaplar (silinmiş ve askıdaki üyeler hariç) bildirim alır. Bildirim hatası iletiyi geri almaz (loglanır).
 */
export async function createPost(
  userId: string,
  input: { topicId: string; body: string; quotedPostId?: string | null; photoIds?: string[]; allowLocked?: boolean },
): Promise<{ postId: string; topic: TopicRef; postCount: number }> {
  const created = await prisma.$transaction(async (tx) => {
    await lockTopic(tx, input.topicId)
    const topicRow = await tx.forumTopic.findFirst({ where: { id: input.topicId, status: "PUBLISHED" }, select: TOPIC_REF_SELECT })
    if (!topicRow) throw new TopicUnavailableError()
    const topic = toTopicRef(topicRow)
    if (topic.locked && !input.allowLocked) throw new TopicLockedError()

    let quotedAuthorId: string | null = null
    if (input.quotedPostId) {
      const q = await tx.forumPost.findFirst({ where: { id: input.quotedPostId, topicId: topic.id, status: "PUBLISHED" }, select: { authorId: true } })
      if (!q) throw new InvalidQuoteError()
      quotedAuthorId = q.authorId
    }

    const post = await tx.forumPost.create({
      data: { topicId: topic.id, authorId: userId, body: input.body, quotedPostId: input.quotedPostId ?? null },
      select: { id: true },
    })
    await attachPostPhotos(tx, { userId, postId: post.id, ids: input.photoIds ?? [] })
    const postCount = await recomputeTopic(tx, topic.id)
    await tx.topicSubscription.upsert({ where: { topicId_userId: { topicId: topic.id, userId } }, create: { topicId: topic.id, userId }, update: {} })

    return { postId: post.id, topic, postCount, quotedAuthorId }
  })
  try {
    await notifyPost(userId, created.topic, created.postId, created.quotedAuthorId, input.body, created.postCount)
  } catch (err) {
    console.error("[forum] bildirim yazılamadı", err)
  }
  await evaluateBadges(userId)
  return { postId: created.postId, topic: created.topic, postCount: created.postCount }
}

async function notifyPost(userId: string, topic: TopicRef, postId: string, quotedAuthorId: string | null, body: string, postCount: number) {
  const payload = { topicId: topic.id, postId, categorySlug: topic.categorySlug, topicSlug: topic.slug, fromUserId: userId }
  const notifyQuote = quotedAuthorId !== null && quotedAuthorId !== userId
  const page = Math.max(Math.ceil(postCount / FORUM_PAGE_SIZE), 1)
  const email = {
    subject: topic.title,
    excerpt: plainExcerpt(body, 160),
    path: `/forum/${topic.categorySlug}/${topic.slug}${page > 1 ? `?sayfa=${page}` : ""}#g-${postId}`,
  }
  const base = { actorId: userId, payload, throttle: { key: "topicId", value: topic.id }, email } as const
  // Alıcı süzme (durum, site içi/e-posta tercihi, kısma) notifyUsers içinde.
  const subs = await prisma.topicSubscription.findMany({ where: { topicId: topic.id, userId: { not: userId } }, select: { userId: true } })
  const replyTo = subs.map((s) => s.userId).filter((id) => !(notifyQuote && id === quotedAuthorId))
  await notifyUsers({ ...base, type: "TOPIC_REPLY", recipientIds: replyTo })
  if (notifyQuote) await notifyUsers({ ...base, type: "QUOTE", recipientIds: [quotedAuthorId!] })
}

/** İleti düzenler (sahiplik action'da `can()` ile denetlenir). Başlık yalnızca ilk iletide değişir; slug sabit kalır. */
export async function editPost(post: Pick<PostRef, "id" | "authorId" | "topicId" | "isFirstPost">, input: { body: string; title?: string; photoIds?: string[] }): Promise<void> {
  const keys = await prisma.$transaction(async (tx) => {
    const res = await tx.forumPost.updateMany({ where: { id: post.id, status: "PUBLISHED" }, data: { body: input.body, editedAt: new Date() } })
    if (res.count === 0) throw new PostUnavailableError()
    if (input.title && post.isFirstPost) await tx.forumTopic.update({ where: { id: post.topicId }, data: { title: input.title } })
    return input.photoIds ? syncPostPhotos(tx, { userId: post.authorId, postId: post.id, ids: input.photoIds }) : []
  })
  await deletePhotoObjects(keys)
  if (input.photoIds) await evaluateBadges(post.authorId)
}

export type DeleteResult = { topicDeleted: boolean }

/**
 * Yumuşak silme. İlk ileti silinirse konu da DELETED olur; üye bunu yalnızca konuda başka yayındaki
 * ileti yokken yapabilir (moderatör her zaman). Başkasının içeriğini silen moderatör AuditLog'a yazılır.
 */
export async function deletePost(post: Pick<PostRef, "id" | "authorId" | "topicId" | "isFirstPost">, actor: { id: string; isModerator: boolean }): Promise<DeleteResult> {
  let keys: string[] = []
  const result = await prisma.$transaction(async (tx) => {
    await lockTopic(tx, post.topicId)
    const current = await tx.forumPost.findUnique({ where: { id: post.id }, select: { status: true } })
    if (!current || current.status !== "PUBLISHED") return { topicDeleted: false }

    if (post.isFirstPost) {
      if (!actor.isModerator) {
        const others = await tx.forumPost.count({ where: { topicId: post.topicId, status: "PUBLISHED", id: { not: post.id } } })
        if (others > 0) throw new FirstPostHasRepliesError()
      }
      await tx.forumPost.update({ where: { id: post.id }, data: { status: "DELETED" } })
      await tx.forumTopic.update({ where: { id: post.topicId }, data: { status: "DELETED" } })
      await recomputeTopic(tx, post.topicId)
    } else {
      await tx.forumPost.update({ where: { id: post.id }, data: { status: "DELETED" } })
      await recomputeTopic(tx, post.topicId)
    }
    // Konu kalkınca altındaki tüm iletilerin fotoğrafları da erişilemez olmalı.
    keys = await markPostPhotosDeleted(tx, post.isFirstPost ? { topicId: post.topicId } : { id: post.id })
    if (actor.id !== post.authorId) {
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: post.isFirstPost ? "forum_topic.delete" : "forum_post.delete",
          targetType: post.isFirstPost ? "FORUM_TOPIC" : "FORUM_POST",
          targetId: post.isFirstPost ? post.topicId : post.id,
          metadata: { authorId: post.authorId, postId: post.id },
        },
      })
    }
    return { topicDeleted: post.isFirstPost }
  })
  await deletePhotoObjects(keys)
  return result
}

// ---------------------------------------------------------------------------
// Yazma: beğeni, takip, moderasyon
// ---------------------------------------------------------------------------

/** Beğeni aç/kapat; likeCount'u iletiyi kilitleyerek yeniden sayar. Kendi iletisi beğenilemez. */
export async function setLike(userId: string, post: Pick<PostRef, "id" | "authorId">, on: boolean): Promise<number> {
  if (post.authorId === userId) throw new SelfLikeError()
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "ForumPost" WHERE "id" = ${post.id} FOR UPDATE`
    const key = { postId: post.id, userId }
    if (on) await tx.forumPostLike.upsert({ where: { postId_userId: key }, create: key, update: {} })
    else await tx.forumPostLike.deleteMany({ where: key })
    const likeCount = await tx.forumPostLike.count({ where: { postId: post.id } })
    await tx.forumPost.update({ where: { id: post.id }, data: { likeCount } })
    return likeCount
  })
}

export async function setSubscription(userId: string, topicId: string, on: boolean): Promise<void> {
  const key = { topicId, userId }
  if (on) await prisma.topicSubscription.upsert({ where: { topicId_userId: key }, create: key, update: {} })
  else await prisma.topicSubscription.deleteMany({ where: key })
}

/** Sabitle/kilitle (moderatör; yetki action'da). Değer değiştiyse AuditLog yazılır. */
export async function setTopicFlag(actorId: string, topicId: string, flag: TopicFlag, on: boolean): Promise<{ changed: boolean }> {
  return prisma.$transaction(async (tx) => {
    await lockTopic(tx, topicId)
    const t = await tx.forumTopic.findFirst({ where: { id: topicId, status: "PUBLISHED" }, select: { pinned: true, locked: true } })
    if (!t) throw new TopicUnavailableError()
    if (t[flag] === on) return { changed: false }
    await tx.forumTopic.update({ where: { id: topicId }, data: { [flag]: on } })
    const action = flag === "pinned" ? (on ? "forum_topic.pin" : "forum_topic.unpin") : on ? "forum_topic.lock" : "forum_topic.unlock"
    await tx.auditLog.create({ data: { actorId, action, targetType: "FORUM_TOPIC", targetId: topicId } })
    return { changed: true }
  })
}
