import type { CampsiteDetail } from "@/lib/services/campsites"
import { campTitle } from "@/lib/ui/display-name"

/** Saf JSON-LD üreticileri (aşama h). Enjeksiyon (`<` kaçışı) components/seo/json-ld.tsx'te yapılır. */

const SCHEMA = "https://schema.org"

export function siteBase(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3100").replace(/\/+$/, "")
}

/** Yol (örn. "/kamp/x") → mutlak URL. Zaten mutlaksa (http/https) olduğu gibi döner. */
export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path
  return `${siteBase()}${path.startsWith("/") ? path : `/${path}`}`
}

const AMENITY_FEATURES: Array<{ key: keyof CampsiteDetail["amenities"]; name: string }> = [
  { key: "water", name: "Su" },
  { key: "electricity", name: "Elektrik" },
  { key: "shower", name: "Duş" },
  { key: "toilet", name: "Tuvalet" },
  { key: "nearSea", name: "Denize yakın" },
  { key: "forested", name: "Ormanlık" },
]

export function campgroundJsonLd(c: CampsiteDetail): object {
  const url = absoluteUrl(`/kamp/${c.slug}`)
  const out: Record<string, unknown> = {
    "@context": SCHEMA,
    "@type": "Campground",
    "@id": url,
    name: campTitle(c).title,
    url,
    geo: { "@type": "GeoCoordinates", latitude: c.lat, longitude: c.lng },
  }

  const address: Record<string, unknown> = { "@type": "PostalAddress", addressCountry: "TR" }
  if (c.province?.name) address.addressRegion = c.province.name
  if (c.district?.name) address.addressLocality = c.district.name
  if (c.address?.trim()) address.streetAddress = c.address.trim()
  out.address = address

  if (c.description?.trim()) out.description = c.description.trim()
  if (c.phone?.trim()) out.telephone = c.phone.trim()
  if (c.website?.trim() && /^https?:\/\//i.test(c.website.trim())) out.sameAs = [c.website.trim()]

  if (c.fee === "FREE") out.isAccessibleForFree = true
  else if (c.fee === "PAID") out.isAccessibleForFree = false

  if (c.amenities.pets === true) out.petsAllowed = true
  else if (c.amenities.pets === false) out.petsAllowed = false

  const features: object[] = []
  for (const { key, name } of AMENITY_FEATURES) {
    const v = c.amenities[key]
    if (v === true || v === false) features.push({ "@type": "LocationFeatureSpecification", name, value: v })
  }
  for (const [v, name] of [
    [c.tentsAllowed, "Çadıra uygun"],
    [c.caravansAllowed, "Karavana uygun"],
  ] as const) {
    if (v === true || v === false) features.push({ "@type": "LocationFeatureSpecification", name, value: v })
  }
  if (features.length) out.amenityFeature = features

  if (c.ratingCount >= 1 && c.ratingAvg !== null) {
    out.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Math.round(c.ratingAvg * 10) / 10,
      reviewCount: c.ratingCount,
      bestRating: 5,
      worstRating: 1,
    }
  }

  // Yalnızca yayındaki üye fotoğrafı/kapak (detay yüklemesi zaten PUBLISHED fotoğrafları verir).
  const images = [...new Set([c.coverPhotoUrl, ...c.photos.map((p) => p.url)].filter((u): u is string => !!u))].slice(0, 5).map(absoluteUrl)
  if (images.length) out.image = images

  return out
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]): object {
  return {
    "@context": SCHEMA,
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: absoluteUrl(it.path) })),
  }
}

export function itemListJsonLd(paths: string[]): object {
  return {
    "@context": SCHEMA,
    "@type": "ItemList",
    itemListElement: paths.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: absoluteUrl(p) })),
  }
}

/** Blog yazısı. Yazar ve yayıncı Campinly'dir (ana sayfadaki Organization ile aynı @id). */
export function blogPostingJsonLd(p: { title: string; description: string; path: string; image: string; topic: string; publishedAt: string; modifiedAt: string | null }): object {
  const url = absoluteUrl(p.path)
  const org = { "@type": "Organization", "@id": `${siteBase()}/#organization`, name: "Campinly", url: siteBase(), logo: absoluteUrl("/icon.svg") }
  return {
    "@context": SCHEMA,
    "@type": "BlogPosting",
    "@id": url,
    mainEntityOfPage: url,
    url,
    headline: p.title,
    description: p.description,
    image: [absoluteUrl(p.image)],
    datePublished: p.publishedAt,
    dateModified: p.modifiedAt ?? p.publishedAt,
    articleSection: p.topic,
    inLanguage: "tr",
    isPartOf: { "@id": absoluteUrl("/blog#blog") },
    author: org,
    publisher: org,
  }
}

/** Markdown → düz metin (JSON-LD `text`). Kod blokları ve HTML atılır; bağlantı/görsel yalnızca etiketi kalır. */
export function forumPlainText(markdown: string, max = 5000): string {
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

type ForumJsonLdAuthor = { name: string; path: string | null }

function personJsonLd(a: ForumJsonLdAuthor): Record<string, unknown> {
  const out: Record<string, unknown> = { "@type": "Person", name: a.name }
  if (a.path) out.url = absoluteUrl(a.path)
  return out
}

const interaction = (type: string, count: number) => ({ "@type": "InteractionCounter", interactionType: `${SCHEMA}/${type}`, userInteractionCount: count })

/**
 * DiscussionForumPosting (Google "Discussion forum" yapılandırılmış verisi). Zorunlu: author.name, datePublished,
 * text|image|video (yorumlarda da aynı). Önerilen: author.url, comment, commentCount, dateModified, headline, url,
 * interactionStatistic, isPartOf. `text` boşsa (ör. sonraki sayfalarda) alan yazılmaz.
 * `path` konunun 1. sayfa yoludur (çok sayfalı konuda Google ilk sayfa adresini ister); yorum adresi `<path>#g-<id>`.
 */
export function forumTopicJsonLd(t: {
  title: string
  path: string
  categoryName: string
  author: ForumJsonLdAuthor
  text: string
  /** Yayındaki fotoğraflar (tam adres). */
  images?: string[]
  publishedAt: string
  modifiedAt: string | null
  replyCount: number
  likeCount: number
  comments: { id: string; text: string; author: ForumJsonLdAuthor; publishedAt: string; likeCount: number; images?: string[] }[]
}): object {
  const url = absoluteUrl(t.path)
  const out: Record<string, unknown> = {
    "@context": SCHEMA,
    "@type": "DiscussionForumPosting",
    "@id": url,
    headline: t.title,
    url,
    author: personJsonLd(t.author),
    datePublished: t.publishedAt,
  }
  if (t.text) out.text = t.text
  if (t.images?.length) out.image = t.images
  if (t.modifiedAt) out.dateModified = t.modifiedAt
  // Kategori sayfası: konu yolunun son parçası atılır (/forum/<kategori>/<konu> → /forum/<kategori>).
  const categoryPath = t.path.replace(/[?#].*$/, "").replace(/\/[^/]+\/?$/, "")
  if (categoryPath && categoryPath !== t.path) out.isPartOf = { "@type": "WebPage", name: t.categoryName, url: absoluteUrl(categoryPath) }
  out.commentCount = t.replyCount
  out.interactionStatistic = [interaction("CommentAction", t.replyCount), interaction("LikeAction", t.likeCount)]
  if (t.comments.length > 0) {
    out.comment = t.comments.map((c) => {
      const cu = `${url}#g-${c.id}`
      const comment: Record<string, unknown> = {
        "@type": "Comment",
        "@id": cu,
        url: cu,
        author: personJsonLd(c.author),
        datePublished: c.publishedAt,
        interactionStatistic: interaction("LikeAction", c.likeCount),
      }
      if (c.text) comment.text = c.text
      if (c.images?.length) comment.image = c.images
      return comment
    })
  }
  return out
}
