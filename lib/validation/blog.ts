import { z } from "zod"

import { badBlogImages, BLOG_BODY_MAX, BLOG_BODY_MIN_WORDS, BLOG_EXCERPT_MAX, BLOG_EXCERPT_MIN, BLOG_FEATURES, BLOG_TITLE_MAX, BLOG_TOPICS, isBlogImage } from "@/lib/content/blog"

const line = (s: string) => s.replace(/\s+/g, " ").trim()
const orNull = (s: string) => s || null

export const blogIdSchema = z.string().regex(/^[a-z0-9]{10,40}$/)

/** Taslak eksik olabilir; yayın için aranan koşullar `publishErrors`ta. */
export const blogPostSchema = z.object({
  title: z.string().transform(line).pipe(z.string().min(3, "Başlık yaz.").max(BLOG_TITLE_MAX, `Başlık en çok ${BLOG_TITLE_MAX} karakter olabilir.`)),
  slug: z.string().trim().max(80).regex(/^([a-z0-9]+(-[a-z0-9]+)*)?$/, "Adres yalnızca küçük harf, rakam ve tire içerebilir."),
  excerpt: z.string().transform(line).pipe(z.string().max(BLOG_EXCERPT_MAX, `Özet en çok ${BLOG_EXCERPT_MAX} karakter olabilir.`)),
  body: z
    .string()
    .max(BLOG_BODY_MAX, "Yazı çok uzun.")
    .transform((s) => s.replace(/\r\n?/g, "\n").trim())
    .refine((s) => badBlogImages(s).length === 0, "Metinde başka siteden bir görsel var. Görselleri “Fotoğraf ekle” ile yükle."),
  topic: z.enum(BLOG_TOPICS.map((t) => t.slug)),
  cover: z.string().refine(isBlogImage, "Bir kapak fotoğrafı seç."),
  coverAlt: z.string().transform(line).pipe(z.string().max(160, "Açıklama en çok 160 karakter olabilir.")),
  campProvince: z.string().regex(/^([a-z0-9]+(-[a-z0-9]+)*)?$/).max(80).transform(orNull),
  campFeature: z.union([z.literal(""), z.enum(BLOG_FEATURES.map((f) => f.value))]).transform(orNull),
})
export type BlogPostInput = z.input<typeof blogPostSchema>
export type BlogPostData = z.output<typeof blogPostSchema>

export function publishErrors(d: Pick<BlogPostData, "excerpt" | "body" | "coverAlt">): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  if (d.excerpt.length < BLOG_EXCERPT_MIN) out.excerpt = [`Yayınlamak için özet en az ${BLOG_EXCERPT_MIN} karakter olmalı; arama sonucunda bu metin görünür.`]
  if (d.body.split(/\s+/).filter(Boolean).length < BLOG_BODY_MIN_WORDS) out.body = [`Yayınlamak için yazı en az ${BLOG_BODY_MIN_WORDS} kelime olmalı.`]
  if (!d.coverAlt) out.coverAlt = ["Yayınlamak için fotoğrafta ne göründüğünü yaz."]
  return out
}
