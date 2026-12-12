import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import type { AuthzUser } from "@/lib/authz"
import { badBlogImages, blogCampsHref, blogHeadings, parseBlogImage } from "@/lib/content/blog"
import { prisma } from "@/lib/db"
import { blogPostSchema } from "@/lib/validation/blog"
import { mkUser, run } from "./admin/test-helpers"

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }))

import { BlogConflictError, BlogInputError, deleteBlogPost, getBlogPost, listBlogPosts, saveBlogPost } from "./blog"
import { loadSitemapEntries } from "./sitemap-data"

const userIds: string[] = []
let admin: AuthzUser
let moderator: AuthzUser
const slug = `blog-${run}`.toLowerCase()
const input = { title: "Sınama yazısı", slug, excerpt: "Arama sonucunda görünecek kadar uzun bir özet metni burada durur.", body: `## Bölüm\n\n${"kelime ".repeat(160)}`, topic: "rotalar" as const, cover: "/foto/hero.jpg", coverAlt: "Çadır", campProvince: "", campFeature: "" as const }
const data = (o: Partial<typeof input> = {}) => blogPostSchema.parse({ ...input, ...o })

beforeAll(async () => {
  const as = async (key: string, role: "ADMIN" | "MODERATOR"): Promise<AuthzUser> => {
    const u = await mkUser(userIds, key)
    await prisma.user.update({ where: { id: u.id }, data: { role, emailVerified: new Date() } })
    return { id: u.id, role, status: "ACTIVE", suspendedUntil: null, emailVerified: true }
  }
  admin = await as("bla", "ADMIN")
  moderator = await as("blm", "MODERATOR")
})

afterAll(async () => {
  await prisma.blogPost.deleteMany({ where: { slug: { startsWith: slug } } })
  await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
})

describe("blog servisi", () => {
  it("taslak herkese kapalıdır; yayınlanınca listeye, sayfaya ve site haritasına girer; kaldırılınca çıkar", async () => {
    const visible = async () => [!!(await getBlogPost(slug)), (await listBlogPosts()).some((p) => p.slug === slug), (await loadSitemapEntries()).some((e) => e.url.endsWith(`/blog/${slug}`))]
    const draft = await saveBlogPost(admin, { id: null, baseUpdatedAt: null, status: "DRAFT", data: data() })
    expect(draft.tags).toEqual([])
    expect(await visible()).toEqual([false, false, false])

    const live = await saveBlogPost(admin, { id: draft.id, baseUpdatedAt: draft.updatedAt, status: "PUBLISHED", data: data() })
    expect(await visible()).toEqual([true, true, true])

    // Eski sürümle kayıt ve yayınlanmış adresi değiştirme reddedilir
    await expect(saveBlogPost(admin, { id: draft.id, baseUpdatedAt: draft.updatedAt, status: "PUBLISHED", data: data() })).rejects.toBeInstanceOf(BlogConflictError)
    await expect(saveBlogPost(admin, { id: draft.id, baseUpdatedAt: live.updatedAt, status: "PUBLISHED", data: data({ slug: `${slug}-x` }) })).rejects.toBeInstanceOf(BlogInputError)

    const off = await saveBlogPost(admin, { id: draft.id, baseUpdatedAt: live.updatedAt, status: "DRAFT", data: data() })
    expect(off.tags.length).toBeGreaterThan(0)
    expect(await visible()).toEqual([false, false, false])
    await deleteBlogPost(admin, draft.id)
    expect(await prisma.blogPost.count({ where: { slug } })).toBe(0)
  })

  it("moderatör yazamaz ve silemez; eksik yazı yayınlanamaz", async () => {
    await expect(saveBlogPost(moderator, { id: null, baseUpdatedAt: null, status: "DRAFT", data: data() })).rejects.toThrow()
    await expect(deleteBlogPost(moderator, "yok")).rejects.toThrow()
    await expect(saveBlogPost(admin, { id: null, baseUpdatedAt: null, status: "PUBLISHED", data: data({ body: "kısa", excerpt: "", coverAlt: "" }) })).rejects.toMatchObject({
      fieldErrors: { body: expect.any(Array), excerpt: expect.any(Array), coverAlt: expect.any(Array) },
    })
  })
})

describe("blog kuralları", () => {
  it("başlık kimlikleri tekildir ve Türkçe harfleri çevirir", () => {
    expect(blogHeadings("## Çadır yeri\n\nmetin\n\n## Çadır yeri\n\n### Alt").map((h) => [h.id, h.depth])).toEqual([["cadir-yeri", 2], ["cadir-yeri-2", 2], ["alt", 3]])
  })
  it("dış görseli reddeder, yüklenen görselin ölçüsünü okur", () => {
    const key = "blog/0f8fad5b-d9cb-469f-a165-70867728950e-1600.webp"
    expect(badBlogImages(`![a](https://kotu.example/x.png) ![b](${key}#1600x900)`)).toEqual(["https://kotu.example/x.png"])
    expect(parseBlogImage(`${key}#1600x900`, "http://m/b")).toEqual({ src: `http://m/b/${key}`, width: 1600, height: 900 })
    expect(parseBlogImage("/foto/../gizli.jpg", "")).toBeNull()
  })
  it("yalnız il seçiliyse il sayfasına bağlanır", () => {
    expect(blogCampsHref("mugla", null)).toBe("/kamp-alanlari/mugla")
    expect(blogCampsHref("mugla", "deniz")).toBe("/kamp-alanlari?il=mugla&olanak=deniz")
    expect(blogCampsHref(null, null)).toBeNull()
  })
})
