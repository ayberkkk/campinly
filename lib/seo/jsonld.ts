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

export function forumTopicJsonLd(t: {
  title: string
  path: string
  author: { name: string; path: string | null }
  publishedAt: string
  replyCount: number
}): object {
  const url = absoluteUrl(t.path)
  const author: Record<string, unknown> = { "@type": "Person", name: t.author.name }
  if (t.author.path) author.url = absoluteUrl(t.author.path)
  return {
    "@context": SCHEMA,
    "@type": "DiscussionForumPosting",
    "@id": url,
    headline: t.title,
    url,
    author,
    datePublished: t.publishedAt,
    interactionStatistic: {
      "@type": "InteractionCounter",
      interactionType: `${SCHEMA}/CommentAction`,
      userInteractionCount: t.replyCount,
    },
  }
}
