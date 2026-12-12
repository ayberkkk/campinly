import "server-only"
import { assertCan, type AuthzUser } from "@/lib/authz"
import { prisma } from "@/lib/db"
import { isReservedForumSlug } from "@/lib/forum-gate"
import { Prisma } from "@/lib/generated/prisma/client"
import { foldTr } from "@/lib/services/campsite-filters"
import { forumTags, plainExcerpt, uniqueTopicSlug } from "@/lib/services/forum"
import { DRAFT_PHOTO_WHERE, POST_PHOTO_SELECT, toPostPhoto, type PostPhoto } from "@/lib/services/forum-photos"
import { slugify } from "@/lib/slug"
import { writeAudit } from "./audit"
import { CategoryInUseError, CategoryNameError, TargetNotFoundError } from "./errors"
import { assertFreshCan } from "./shared"

/** Forum yönetimi: konu listesi/ayrıntısı, taşıma, kategoriler. Gizle/sil/yayınla `moderation.ts`, sabitle/kilitle `forum.ts`. */

export const ADMIN_TOPIC_PAGE_SIZE = 25
export const TOPIC_STATES = ["pinned", "locked", "unanswered", "photos"] as const
export type TopicState = (typeof TOPIC_STATES)[number]
export const TOPIC_STATUSES = ["PUBLISHED", "HIDDEN", "DELETED"] as const
export type TopicStatus = (typeof TOPIC_STATUSES)[number]

const AUTHOR = { id: true, username: true, displayName: true, status: true } as const
type AuthorRow = { id: string; username: string; displayName: string; status: string }
export type AdminForumAuthor = { id: string; username: string; displayName: string }
const authorOf = (a: AuthorRow): AdminForumAuthor => ({ id: a.id, username: a.username, displayName: a.status === "DELETED" ? "Silinmiş üye" : a.displayName })

export type AdminTopicRow = {
  id: string
  title: string
  slug: string
  category: { slug: string; name: string }
  author: AdminForumAuthor
  status: string
  pinned: boolean
  locked: boolean
  replyCount: number
  lastPostAt: string
  createdAt: string
}

export async function listAdminTopics(
  viewer: AuthzUser,
  f: { q?: string; category?: string; status?: TopicStatus; state?: TopicState; page?: number },
): Promise<{ items: AdminTopicRow[]; total: number; page: number; pageCount: number }> {
  assertCan(viewer, "content.hide")
  const and: Prisma.ForumTopicWhereInput[] = []
  if (f.category) and.push({ category: { slug: f.category } })
  // Süzgeç yoksa silinenler gizlenir; açıkça istenince listelenir.
  and.push(f.status ? { status: f.status } : { status: { not: "DELETED" } })
  if (f.state === "pinned") and.push({ pinned: true })
  if (f.state === "locked") and.push({ locked: true })
  if (f.state === "unanswered") and.push({ postCount: { lte: 1 } })
  if (f.state === "photos") and.push({ posts: { some: { photos: { some: { status: { not: "DELETED" } } } } } })
  if (f.q) {
    const author = f.q.replace(/^@/, "")
    and.push({ OR: [{ title: { contains: f.q, mode: "insensitive" } }, { slug: { contains: slugify(foldTr(f.q)) || f.q } }, { author: { username: { contains: author, mode: "insensitive" } } }] })
  }
  const where = { AND: and }
  const total = await prisma.forumTopic.count({ where })
  const pageCount = Math.max(Math.ceil(total / ADMIN_TOPIC_PAGE_SIZE), 1)
  const page = Math.min(Math.max(Math.trunc(f.page ?? 1) || 1, 1), pageCount)
  const rows = await prisma.forumTopic.findMany({
    where,
    orderBy: [{ lastPostAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * ADMIN_TOPIC_PAGE_SIZE,
    take: ADMIN_TOPIC_PAGE_SIZE,
    select: { id: true, title: true, slug: true, status: true, pinned: true, locked: true, postCount: true, lastPostAt: true, createdAt: true, category: { select: { slug: true, name: true } }, author: { select: AUTHOR } },
  })
  const items = rows.map(({ postCount, ...r }) => ({ ...r, author: authorOf(r.author), replyCount: Math.max(postCount - 1, 0), lastPostAt: r.lastPostAt.toISOString(), createdAt: r.createdAt.toISOString() }))
  return { items, total, page, pageCount }
}

export const ADMIN_POST_PAGE_SIZE = 30

export type AdminPostRow = {
  id: string
  author: AdminForumAuthor
  body: string
  status: string
  isFirstPost: boolean
  likeCount: number
  createdAt: string
  openReports: number
  photos: (PostPhoto & { status: string })[]
}
export type AdminTopicDetail = Omit<AdminTopicRow, "replyCount"> & { campsite: { slug: string; name: string } | null; posts: AdminPostRow[]; total: number; page: number; pageCount: number }

/** Konu ve tüm iletileri (gizli ve silinmişler dahil). */
export async function getAdminTopic(viewer: AuthzUser, id: string, page = 1): Promise<AdminTopicDetail | null> {
  assertCan(viewer, "content.hide")
  const t = await prisma.forumTopic.findUnique({
    where: { id },
    select: { id: true, title: true, slug: true, status: true, pinned: true, locked: true, lastPostAt: true, createdAt: true, category: { select: { slug: true, name: true } }, author: { select: AUTHOR }, campsite: { select: { slug: true, name: true } } },
  })
  if (!t) return null
  const total = await prisma.forumPost.count({ where: { topicId: id } })
  const pageCount = Math.max(Math.ceil(total / ADMIN_POST_PAGE_SIZE), 1)
  const p = Math.min(Math.max(Math.trunc(page) || 1, 1), pageCount)
  const rows = await prisma.forumPost.findMany({
    where: { topicId: id },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    skip: (p - 1) * ADMIN_POST_PAGE_SIZE,
    take: ADMIN_POST_PAGE_SIZE,
    select: {
      id: true, body: true, status: true, isFirstPost: true, likeCount: true, createdAt: true, author: { select: AUTHOR },
      photos: { where: { status: { not: "DELETED" } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { ...POST_PHOTO_SELECT, status: true } },
    },
  })
  const reports = await prisma.report.groupBy({
    by: ["targetId"],
    where: { status: "OPEN", OR: [{ targetType: "FORUM_POST", targetId: { in: rows.map((r) => r.id) } }, { targetType: "FORUM_TOPIC", targetId: id }] },
    _count: { _all: true },
  })
  const count = new Map(reports.map((r) => [r.targetId, r._count._all]))
  return {
    ...t,
    author: authorOf(t.author),
    lastPostAt: t.lastPostAt.toISOString(),
    createdAt: t.createdAt.toISOString(),
    posts: rows.map((r) => ({
      id: r.id,
      author: authorOf(r.author),
      body: plainExcerpt(r.body, 600),
      status: r.status,
      isFirstPost: r.isFirstPost,
      likeCount: r.likeCount,
      createdAt: r.createdAt.toISOString(),
      openReports: (count.get(r.id) ?? 0) + (r.isFirstPost ? (count.get(id) ?? 0) : 0),
      photos: r.photos.map((x) => ({ ...toPostPhoto(x), status: x.status })),
    })),
    total,
    page: p,
    pageCount,
  }
}

/**
 * Konuyu başka kategoriye taşır. Hedefte aynı slug varsa sonek alır. Eski adres denetim kaydındaki `fromPath` ile yenisine
 * yönlenir (lib/forum-gate.ts); bu yüzden biçimi `<kategori>/<konu>` olarak kalmalı.
 */
export async function moveTopic(actor: AuthzUser, input: { topicId: string; categorySlug: string; ip?: string | null }): Promise<{ moved: boolean; from: string; to: string; categoryName: string; tags: string[] }> {
  assertCan(actor, "topic.move")
  return prisma.$transaction(async (tx) => {
    await assertFreshCan(tx, actor, "topic.move")
    await tx.$queryRaw`SELECT "id" FROM "ForumTopic" WHERE "id" = ${input.topicId} FOR UPDATE`
    const t = await tx.forumTopic.findUnique({ where: { id: input.topicId }, select: { id: true, slug: true, status: true, authorId: true, categoryId: true, category: { select: { slug: true } } } })
    const cat = await tx.forumCategory.findUnique({ where: { slug: input.categorySlug }, select: { id: true, slug: true, name: true } })
    if (!t || t.status === "DELETED" || !cat) throw new TargetNotFoundError()
    const from = `${t.category.slug}/${t.slug}`
    if (cat.id === t.categoryId) return { moved: false, from, to: from, categoryName: cat.name, tags: [] }
    const taken = await tx.forumTopic.findUnique({ where: { categoryId_slug: { categoryId: cat.id, slug: t.slug } }, select: { id: true } })
    const slug = taken ? await uniqueTopicSlug(tx, cat.id, t.slug) : t.slug
    await tx.forumTopic.update({ where: { id: t.id }, data: { categoryId: cat.id, slug } })
    const to = `${cat.slug}/${slug}`
    await writeAudit(tx, { actorId: actor.id, action: "forum_topic.move", targetType: "FORUM_TOPIC", targetId: t.id, metadata: { fromPath: from, toPath: to, targetUserId: t.authorId }, ip: input.ip })
    return { moved: true, from, to, categoryName: cat.name, tags: [forumTags.index, forumTags.category(t.category.slug), forumTags.category(cat.slug), forumTags.topic(t.id)] }
  })
}

// ---------------------------------------------------------------------------
// Kategoriler (yalnızca yönetici)
// ---------------------------------------------------------------------------

export type AdminCategory = { id: string; slug: string; name: string; description: string; order: number; topicCount: number; publishedCount: number }

export async function listAdminCategories(viewer: AuthzUser): Promise<AdminCategory[]> {
  assertCan(viewer, "content.hide")
  const [rows, published] = await Promise.all([
    prisma.forumCategory.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }], select: { id: true, slug: true, name: true, description: true, order: true, _count: { select: { topics: true } } } }),
    prisma.forumTopic.groupBy({ by: ["categoryId"], where: { status: "PUBLISHED" }, _count: { _all: true } }),
  ])
  const pub = new Map(published.map((p) => [p.categoryId, p._count._all]))
  return rows.map(({ _count, ...c }) => ({ ...c, topicCount: _count.topics, publishedCount: pub.get(c.id) ?? 0 }))
}

/** Oluşturur ya da günceller. Adres (slug) addan üretilir ve SONRADAN DEĞİŞMEZ (bağlantılar kırılmasın). */
export async function saveCategory(actor: AuthzUser, input: { id?: string; name: string; description: string; order: number; ip?: string | null }): Promise<{ slug: string; created: boolean; tags: string[] }> {
  assertCan(actor, "forum.category.manage")
  const data = { name: input.name, description: input.description, order: input.order }
  try {
    return await prisma.$transaction(async (tx) => {
      await assertFreshCan(tx, actor, "forum.category.manage")
      const clash = await tx.forumCategory.findFirst({ where: { name: { equals: input.name, mode: "insensitive" }, ...(input.id ? { id: { not: input.id } } : {}) }, select: { id: true } })
      if (clash) throw new CategoryNameError("Bu adda bir kategori zaten var.")
      if (input.id) {
        const cur = await tx.forumCategory.findUnique({ where: { id: input.id }, select: { slug: true } })
        if (!cur) throw new TargetNotFoundError()
        await tx.forumCategory.update({ where: { id: input.id }, data })
        // Kategori adı konu sayfalarında da yazar; kategorinin kendi etiketi liste sayfalarını tazeler.
        const topics = await tx.forumTopic.findMany({ where: { category: { id: input.id }, status: "PUBLISHED" }, select: { id: true } })
        await writeAudit(tx, { actorId: actor.id, action: "forum_category.update", targetType: "FORUM_CATEGORY", targetId: input.id, metadata: { slug: cur.slug }, ip: input.ip })
        return { slug: cur.slug, created: false, tags: [forumTags.index, forumTags.category(cur.slug), ...topics.map((t) => forumTags.topic(t.id))] }
      }
      const slug = slugify(input.name)
      if (!slug || isReservedForumSlug(slug)) throw new CategoryNameError("Bu ad kullanılamaz; başka bir ad seç.")
      const c = await tx.forumCategory.create({ data: { ...data, slug }, select: { id: true } })
      await writeAudit(tx, { actorId: actor.id, action: "forum_category.create", targetType: "FORUM_CATEGORY", targetId: c.id, metadata: { slug }, ip: input.ip })
      return { slug, created: true, tags: [forumTags.index, forumTags.category(slug)] }
    })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new CategoryNameError("Bu adda bir kategori zaten var.")
    throw err
  }
}

/** Yalnızca hiç konusu olmayan kategori silinir (gizli ve silinmiş konular da sayılır; kayıtları kategoriye bağlıdır). */
export async function deleteCategory(actor: AuthzUser, input: { id: string; ip?: string | null }): Promise<{ slug: string; tags: string[] }> {
  assertCan(actor, "forum.category.manage")
  try {
    return await prisma.$transaction(async (tx) => {
      await assertFreshCan(tx, actor, "forum.category.manage")
      const c = await tx.forumCategory.findUnique({ where: { id: input.id }, select: { slug: true, _count: { select: { topics: true } } } })
      if (!c) throw new TargetNotFoundError()
      if (c._count.topics > 0) throw new CategoryInUseError(c._count.topics)
      await tx.forumCategory.delete({ where: { id: input.id } })
      await writeAudit(tx, { actorId: actor.id, action: "forum_category.delete", targetType: "FORUM_CATEGORY", targetId: input.id, metadata: { slug: c.slug }, ip: input.ip })
      return { slug: c.slug, tags: [forumTags.index, forumTags.category(c.slug)] }
    })
  } catch (err) {
    // Aynı anda konu açıldıysa yabancı anahtar engeller.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2003") throw new CategoryInUseError(1)
    throw err
  }
}

export type ForumStats = { topics: number; posts: number; unanswered: number; hidden: number; pendingPhotos: number; openReports: number }

export async function getForumStats(viewer: AuthzUser): Promise<ForumStats> {
  assertCan(viewer, "content.hide")
  const [topics, posts, unanswered, hidden, pendingPhotos, openReports] = await Promise.all([
    prisma.forumTopic.count({ where: { status: "PUBLISHED" } }),
    prisma.forumPost.count({ where: { status: "PUBLISHED", isFirstPost: false, topic: { status: "PUBLISHED" } } }),
    prisma.forumTopic.count({ where: { status: "PUBLISHED", locked: false, postCount: { lte: 1 } } }),
    prisma.forumTopic.count({ where: { status: "HIDDEN" } }),
    prisma.photo.count({ where: { status: "PENDING", forumPostId: { not: null }, NOT: DRAFT_PHOTO_WHERE } }),
    prisma.report.count({ where: { status: "OPEN", targetType: { in: ["FORUM_TOPIC", "FORUM_POST"] } } }),
  ])
  return { topics, posts, unanswered, hidden, pendingPhotos, openReports }
}
