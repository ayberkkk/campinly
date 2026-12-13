import "server-only"
import { cacheLife, cacheTag } from "next/cache"

import { assertCan, type AuthzUser } from "@/lib/authz"
import { degradeCache } from "@/lib/cache/read-fallback"
import { blogFeature, blogImageUrl, blogTopic, readingMinutes } from "@/lib/content/blog"
import { prisma } from "@/lib/db"
import { Prisma } from "@/lib/generated/prisma/client"
import { SITEMAP_TAG } from "@/lib/seo/tags"
import { writeAudit } from "@/lib/services/admin/audit"
import { assertFreshCan } from "@/lib/services/admin/shared"
import { parseCampsiteFilters, searchCampsites } from "@/lib/services/campsites"
import { slugify } from "@/lib/slug"
import { publicUrl } from "@/lib/storage/url"
import { isUnnamed } from "@/lib/ui/display-name"
import { publishErrors, type BlogPostData } from "@/lib/validation/blog"

/** Blog servisi. Herkese açık okumalar yalnızca PUBLISHED; hepsi `BLOG_TAG` ile önbelleklenir. Yazma: yalnızca admin. */

export const BLOG_TAG = "blog"
const BLOG_WRITE_TAGS = [BLOG_TAG, SITEMAP_TAG]
/** Liste sayfalarında en çok bu kadar yazı; daha eskisi konu sayfaları ve site haritasından bulunur. */
const LIST_LIMIT = 60

export const mediaBase = () => publicUrl("").replace(/\/+$/, "")

export type BlogCard = { slug: string; title: string; excerpt: string; topic: { slug: string; name: string }; coverUrl: string; coverAlt: string; minutes: number; publishedAt: string }
export type BlogArticle = BlogCard & { body: string; revisedAt: string | null; campProvince: string | null; campFeature: string | null }

const CARD = { slug: true, title: true, excerpt: true, topic: true, cover: true, coverAlt: true, body: true, publishedAt: true } as const
type CardRow = Prisma.BlogPostGetPayload<{ select: typeof CARD }>

function toCard(r: CardRow): BlogCard {
  return {
    slug: r.slug,
    title: r.title,
    excerpt: r.excerpt,
    topic: { slug: r.topic, name: blogTopic(r.topic)?.name ?? "Blog" },
    coverUrl: blogImageUrl(r.cover, mediaBase()),
    coverAlt: r.coverAlt,
    minutes: readingMinutes(r.body),
    publishedAt: (r.publishedAt ?? new Date(0)).toISOString(),
  }
}

export async function listBlogPosts(topic?: string): Promise<BlogCard[]> {
  "use cache"
  cacheTag(BLOG_TAG)
  try {
    const rows = await prisma.blogPost.findMany({ where: { status: "PUBLISHED", topic }, orderBy: [{ publishedAt: "desc" }, { id: "desc" }], take: LIST_LIMIT, select: CARD })
    cacheLife("days")
    return rows.map(toCard)
  } catch (err) {
    degradeCache("blog-list", err)
    return []
  }
}

/** İl sayfasından rehber yazısına bağlantı. */
export async function listBlogPostsByProvince(province: string, take = 2): Promise<{ slug: string; title: string }[]> {
  "use cache"
  cacheTag(BLOG_TAG)
  try {
    const rows = await prisma.blogPost.findMany({ where: { status: "PUBLISHED", campProvince: province }, orderBy: [{ publishedAt: "desc" }, { id: "desc" }], take, select: { slug: true, title: true } })
    cacheLife("days")
    return rows
  } catch (err) {
    degradeCache("blog-province", err)
    return []
  }
}

export async function getBlogPost(slug: string): Promise<BlogArticle | null> {
  "use cache"
  cacheLife("days")
  cacheTag(BLOG_TAG)
  const r = await prisma.blogPost.findUnique({ where: { slug }, select: { ...CARD, status: true, revisedAt: true, campProvince: true, campFeature: true } })
  if (!r || r.status !== "PUBLISHED") return null
  return { ...toCard(r), body: r.body, revisedAt: r.revisedAt?.toISOString() ?? null, campProvince: r.campProvince, campFeature: r.campFeature }
}

/** Okumaya devam: önce aynı konu, sonra en yeniler. */
export async function relatedBlogPosts(slug: string, topic: string, take = 3): Promise<BlogCard[]> {
  const rest = (await listBlogPosts()).filter((p) => p.slug !== slug)
  return [...rest.filter((p) => p.topic.slug === topic), ...rest.filter((p) => p.topic.slug !== topic)].slice(0, take)
}

/** Yazının altındaki canlı kamp kartları: puanı yüksek, adı olan alanlar. */
export async function blogCamps(province: string | null, feature: string | null) {
  "use cache"
  try {
    const query = new URLSearchParams(blogFeature(feature)?.query)
    if (province) query.set("il", province)
    const { items, total } = await searchCampsites({ ...parseCampsiteFilters(query), sort: "rating", pageSize: 24 })
    cacheLife("hours")
    return { items: items.filter((c) => !isUnnamed(c.name)).slice(0, 3), total }
  } catch (err) {
    degradeCache("blog-camps", err)
    return { items: [], total: 0 }
  }
}

// ---------------------------------------------------------------------------
// Yönetim
// ---------------------------------------------------------------------------

export class BlogInputError extends Error {
  constructor(public fieldErrors: Record<string, string[]>) {
    super("Geçersiz blog yazısı")
  }
}
export class BlogNotFoundError extends Error {}
export class BlogConflictError extends Error {}

export async function listAdminBlogPosts(viewer: AuthzUser) {
  assertCan(viewer, "site.content.edit")
  const rows = await prisma.blogPost.findMany({ orderBy: [{ updatedAt: "desc" }], take: 500, select: { id: true, slug: true, title: true, topic: true, status: true, publishedAt: true, updatedAt: true } })
  return rows.map((r) => ({ ...r, topicName: blogTopic(r.topic)?.name ?? r.topic, publishedAt: r.publishedAt?.toISOString() ?? null, updatedAt: r.updatedAt.toISOString() }))
}

export async function getAdminBlogPost(viewer: AuthzUser, id: string) {
  assertCan(viewer, "site.content.edit")
  const r = await prisma.blogPost.findUnique({ where: { id } })
  return r ? { ...r, publishedAt: r.publishedAt?.toISOString() ?? null, updatedAt: r.updatedAt.toISOString() } : null
}

export type SaveBlogResult = { id: string; slug: string; status: "DRAFT" | "PUBLISHED"; everPublished: boolean; updatedAt: string; tags: string[] }

/** `id` null ise yeni yazı. `status` istenen durumdur; yayındaki ya da yayına giden yazı yayın koşullarını sağlamalı. */
export async function saveBlogPost(
  actor: AuthzUser,
  input: { id: string | null; baseUpdatedAt: string | null; status: "DRAFT" | "PUBLISHED"; data: BlogPostData; ip?: string | null },
): Promise<SaveBlogResult> {
  assertCan(actor, "site.content.edit")
  const { data, status } = input
  const slug = data.slug || slugify(data.title)
  if (!slug) throw new BlogInputError({ slug: ["Adres boş olamaz."] })
  if (status === "PUBLISHED") {
    const errors = publishErrors(data)
    if (Object.keys(errors).length) throw new BlogInputError(errors)
  }
  try {
    return await prisma.$transaction(async (tx) => {
      await assertFreshCan(tx, actor, "site.content.edit")
      if (data.campProvince && !(await tx.province.findUnique({ where: { slug: data.campProvince }, select: { id: true } }))) throw new BlogInputError({ campProvince: ["İl bulunamadı."] })
      if (input.id) await tx.$queryRaw`SELECT 1 FROM "BlogPost" WHERE "id" = ${input.id} FOR UPDATE`
      const prev = input.id ? await tx.blogPost.findUnique({ where: { id: input.id } }) : null
      if (input.id && !prev) throw new BlogNotFoundError()
      if (prev && prev.updatedAt.toISOString() !== input.baseUpdatedAt) throw new BlogConflictError()
      // Yayına girmiş yazının adresi değişmez: arama sonuçlarındaki ve paylaşılmış bağlantılar kırılmasın.
      if (prev?.publishedAt && slug !== prev.slug) throw new BlogInputError({ slug: ["Yayınlanmış yazının adresi değiştirilemez."] })

      const now = new Date()
      const textChanged = !!prev && (prev.title !== data.title || prev.body !== data.body)
      const row = {
        ...data,
        slug,
        status,
        publishedAt: prev?.publishedAt ?? (status === "PUBLISHED" ? now : null),
        revisedAt: prev?.publishedAt && textChanged ? now : (prev?.revisedAt ?? null),
      }
      const saved = prev ? await tx.blogPost.update({ where: { id: prev.id }, data: row }) : await tx.blogPost.create({ data: row })
      const action = prev?.status === status || (!prev && status === "DRAFT") ? (prev ? "blog.update" : "blog.create") : status === "PUBLISHED" ? "blog.publish" : "blog.unpublish"
      await writeAudit(tx, { actorId: actor.id, action, targetType: "BLOG_POST", targetId: saved.id, metadata: { slug: saved.slug }, ip: input.ip })
      const visible = prev?.status === "PUBLISHED" || status === "PUBLISHED"
      return { id: saved.id, slug: saved.slug, status: saved.status, everPublished: !!saved.publishedAt, updatedAt: saved.updatedAt.toISOString(), tags: visible ? BLOG_WRITE_TAGS : [] }
    })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new BlogInputError({ slug: ["Bu adreste başka bir yazı var."] })
    throw err
  }
}

/** Kalıcı silme. Yüklenmiş görseller depoda kalır (başka yazıda kullanılıyor olabilir). */
export async function deleteBlogPost(actor: AuthzUser, id: string, ip?: string | null): Promise<string[]> {
  assertCan(actor, "site.content.edit")
  return prisma.$transaction(async (tx) => {
    await assertFreshCan(tx, actor, "site.content.edit")
    const prev = await tx.blogPost.findUnique({ where: { id }, select: { slug: true, status: true } })
    if (!prev) throw new BlogNotFoundError()
    await tx.blogPost.delete({ where: { id } })
    await writeAudit(tx, { actorId: actor.id, action: "blog.delete", targetType: "BLOG_POST", targetId: id, metadata: { slug: prev.slug }, ip })
    return prev.status === "PUBLISHED" ? BLOG_WRITE_TAGS : []
  })
}
