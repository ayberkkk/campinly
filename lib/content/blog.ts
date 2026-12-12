/**
 * Blogun saf kuralları (DB/Next yok): konular, kamp kartı seçenekleri, görsel adresleri, başlık dizini.
 * Sunucu servisi, yönetim düzenleyicisi ve yazı sayfası aynı modülü kullanır.
 */
import { fromMarkdown } from "mdast-util-from-markdown"

import { slugify } from "@/lib/slug"

export const BLOG_TOPICS = [
  { slug: "ilk-kamp", name: "İlk kamp", lead: "Hiç gitmediysen buradan başla: ne götürmeli, çadırı nereye kurmalı, neye dikkat etmeli." },
  { slug: "rotalar", name: "Rotalar", lead: "İl il, kıyı kıyı kamp rotaları. Her yazının altında o bölgenin alanları haritadan canlı gelir." },
  { slug: "ekipman", name: "Ekipman", lead: "Çadır, uyku tulumu, mat ve mutfak: neye para vermeli, neyi evden götürmeli." },
  { slug: "karavan", name: "Karavan", lead: "Karavanla yola çıkanlar için hazırlık, su, elektrik ve park." },
  { slug: "kurallar", name: "Kurallar ve güvenlik", lead: "Ateş, orman, çöp ve hava. Hem sana hem yere zarar gelmesin diye." },
] as const
export type BlogTopicSlug = (typeof BLOG_TOPICS)[number]["slug"]
export const blogTopic = (slug: string) => BLOG_TOPICS.find((t) => t.slug === slug)

/** Yazının altındaki kamp kartlarını süzen özellikler; `query` kamp listesinin adres sorgusudur. */
export const BLOG_FEATURES = [
  { value: "ucretsiz", label: "Ücretsiz", query: "ucret=ucretsiz" },
  { value: "cadir", label: "Çadıra uygun", query: "cadir=1" },
  { value: "karavan", label: "Karavana uygun", query: "karavan=1" },
  { value: "deniz", label: "Denize yakın", query: "olanak=deniz" },
  { value: "orman", label: "Orman içi", query: "olanak=orman" },
  { value: "su", label: "Suyu olan", query: "olanak=su" },
  { value: "elektrik", label: "Elektrikli", query: "olanak=elektrik" },
  { value: "evcil", label: "Evcil hayvan kabul eden", query: "olanak=evcil" },
] as const
export const blogFeature = (value: string | null) => BLOG_FEATURES.find((f) => f.value === value)

/** Kartların "tümünü gör" bağlantısı. Yalnız il seçiliyse dizine giren il sayfası. */
export function blogCampsHref(province: string | null, feature: string | null): string | null {
  const f = blogFeature(feature)
  if (province && !f) return `/kamp-alanlari/${province}`
  if (!f) return null
  return `/kamp-alanlari?${province ? `il=${province}&` : ""}${f.query}`
}

/** Kapak için sitedeki hazır görseller */
export const BLOG_STOCK = [
  ...["hero", "gece", "baslangic", "karavan", "aile"].map((n) => `/foto/${n}.jpg`),
  ...["adana", "ankara", "artvin", "aydin", "balikesir", "bitlis", "bolu", "burdur", "denizli", "erzurum", "eskisehir", "gaziantep", "giresun", "kars", "kirklareli", "konya", "manisa", "mardin", "mersin", "nevsehir", "sakarya", "sanliurfa", "trabzon", "van"].map((n) => `/foto/il/${n}.jpg`),
]

/** Bloga yüklenen görselin depo anahtarı (app/api/blog/photo) */
const UPLOAD = /^blog\/[a-z0-9-]{8,60}-1600\.webp$/
export const isBlogImage = (v: string) => BLOG_STOCK.includes(v) || UPLOAD.test(v)

/** Metindeki görsel: "blog/<anahtar>#1600x1067" (ölçü, yüklenirken sayfa kaymasın diye) */
export function parseBlogImage(src: string, mediaBase: string): { src: string; width: number; height: number } | null {
  const [path, size] = src.split("#")
  if (!isBlogImage(path)) return null
  const m = /^(\d{2,4})x(\d{2,4})$/.exec(size ?? "")
  return { src: blogImageUrl(path, mediaBase), width: m ? Number(m[1]) : 1600, height: m ? Number(m[2]) : 1067 }
}
export const blogImageUrl = (v: string, mediaBase: string) => (v.startsWith("/") ? v : `${mediaBase}/${v}`)

/** Kabul edilmeyen görsel adresleri (dış site, yanlış yol) */
export function badBlogImages(markdown: string): string[] {
  return [...markdown.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]*)/g)].map((m) => m[1]).filter((s) => !isBlogImage(s.split("#")[0]))
}

export type BlogHeading = { id: string; text: string; depth: 2 | 3; offset: number }

type Node = { type: string; value?: string; depth?: number; children?: Node[]; position?: { start: { offset?: number } } }
const textOf = (n: Node): string => n.value ?? (n.children ?? []).map(textOf).join("")

/** Başlık dizini. `offset` yazı gövdesini çizen bileşenin aynı başlığa aynı `id`yi vermesini sağlar. Metindeki # da h2 sayılır. */
export function blogHeadings(markdown: string): BlogHeading[] {
  const seen = new Map<string, number>()
  const out: BlogHeading[] = []
  for (const n of (fromMarkdown(markdown) as Node).children ?? []) {
    if (n.type !== "heading") continue
    const text = textOf(n).trim()
    const base = slugify(text, 60) || "bolum"
    const k = (seen.get(base) ?? 0) + 1
    seen.set(base, k)
    out.push({ id: k > 1 ? `${base}-${k}` : base, text, depth: (n.depth ?? 2) <= 2 ? 2 : 3, offset: n.position?.start.offset ?? -1 })
  }
  return out
}

/** Dakikada 200 kelime */
export const readingMinutes = (markdown: string) => Math.max(1, Math.round(markdown.split(/\s+/).filter(Boolean).length / 200))

export const BLOG_TITLE_MAX = 100
export const BLOG_EXCERPT_MIN = 50
export const BLOG_EXCERPT_MAX = 170
export const BLOG_BODY_MAX = 60_000
/** Yayın için en az metin (ince içerik aramada zarar verir) */
export const BLOG_BODY_MIN_WORDS = 150
