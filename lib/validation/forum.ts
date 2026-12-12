import { z } from "zod"

import { MAX_PHOTOS_PER_POST } from "@/lib/services/photo-limits"

export const TOPIC_TITLE_MIN = 8
export const TOPIC_TITLE_MAX = 120
export const POST_BODY_MIN = 2
export const FIRST_POST_BODY_MIN = 20
export const POST_BODY_MAX = 10_000

export const ID_RE = /^[a-z0-9]{10,40}$/
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const id = (msg: string) => z.string().regex(ID_RE, msg)
const slug = z.string().max(200).regex(SLUG_RE, "Geçersiz bağlantı.")

const title = z
  .string()
  .transform((s) => s.replace(/\s+/g, " ").trim())
  .pipe(
    z
      .string()
      .min(TOPIC_TITLE_MIN, `Başlık en az ${TOPIC_TITLE_MIN} karakter olmalı.`)
      .max(TOPIC_TITLE_MAX, `Başlık en çok ${TOPIC_TITLE_MAX} karakter olabilir.`),
  )

/** Gövde: satır sonları normalleşir, kırpılır. İlk gönderi daha uzun olmalı. */
export function bodySchema(min: number, label = "İleti") {
  return z
    .string()
    .transform((s) => s.replace(/\r\n?/g, "\n").trim())
    .pipe(
      z
        .string()
        .min(min, `${label} en az ${min} karakter olmalı.`)
        .max(POST_BODY_MAX, `${label} en çok ${POST_BODY_MAX} karakter olabilir.`),
    )
}

/** Boş dize → undefined. */
const optional = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === "" || v === null ? undefined : v), schema.optional())

/** İletiye bağlanacak fotoğraf kimlikleri (önceden yüklenmiş taslaklar). */
const photoIds = z.array(id("Fotoğraf bulunamadı.")).max(MAX_PHOTOS_PER_POST, `Bir iletiye en çok ${MAX_PHOTOS_PER_POST} fotoğraf ekleyebilirsin.`).default([])

export const createTopicSchema = z.object({
  photoIds,
  categorySlug: slug,
  title,
  body: bodySchema(FIRST_POST_BODY_MIN, "İlk ileti"),
  campsiteSlug: optional(slug),
})
export type CreateTopicInput = z.infer<typeof createTopicSchema>

export const createPostSchema = z.object({
  photoIds,
  topicId: id("Konu bulunamadı."),
  body: bodySchema(POST_BODY_MIN),
  quotedPostId: optional(id("Alıntılanan ileti bulunamadı.")),
})
export type CreatePostInput = z.infer<typeof createPostSchema>

/** Düzenlemede asgari uzunluk ilk gönderi olup olmadığına bağlı (eylem katmanı `bodySchema` ile ayrıca denetler). */
export const editPostSchema = z.object({
  /** Tanımsız: formda fotoğraf alanı yok, fotoğraflara dokunulmaz. */
  photoIds: photoIds.removeDefault().optional(),
  postId: id("İleti bulunamadı."),
  body: bodySchema(POST_BODY_MIN),
  title: optional(title),
})
export type EditPostInput = z.infer<typeof editPostSchema>

export const postIdSchema = z.object({ postId: id("İleti bulunamadı.") })
export const topicIdSchema = z.object({ topicId: id("Konu bulunamadı.") })

export const onSchema = z.enum(["1", "0"]).transform((v) => v === "1")

export const TOPIC_FLAGS = ["pinned", "locked"] as const
export type TopicFlag = (typeof TOPIC_FLAGS)[number]
export const topicFlagSchema = z.object({
  topicId: id("Konu bulunamadı."),
  flag: z.enum(TOPIC_FLAGS),
  on: onSchema,
})

/** Forum arama sorgusu (?q=): boşluklar tek boşluğa iner, en çok 80 karakter; 2 karakterden kısaysa "" (arama yapılmaz). */
export const FORUM_QUERY_MIN = 2
export const FORUM_QUERY_MAX = 80
export function parseForumQuery(value: unknown): string {
  const raw = Array.isArray(value) ? value[0] : value
  if (typeof raw !== "string") return ""
  const q = raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, FORUM_QUERY_MAX).trim()
  return q.length >= FORUM_QUERY_MIN ? q : ""
}

/** Sayfa numarası (?sayfa=): geçersizse 1. */
export const MAX_PAGE = 500
export function parsePage(raw: string | string[] | undefined, max = MAX_PAGE): number {
  const v = Array.isArray(raw) ? raw[0] : raw
  const n = Number.parseInt(v ?? "", 10)
  return Number.isFinite(n) && n >= 1 ? Math.min(n, max) : 1
}
