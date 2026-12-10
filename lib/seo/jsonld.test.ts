import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { CampsiteDetail } from "@/lib/services/campsites"
import { absoluteUrl, breadcrumbJsonLd, campgroundJsonLd, forumTopicJsonLd, itemListJsonLd } from "./jsonld"

const ORIGINAL = process.env.NEXT_PUBLIC_SITE_URL
beforeEach(() => {
  process.env.NEXT_PUBLIC_SITE_URL = "https://ornek.test/"
})
afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.NEXT_PUBLIC_SITE_URL
  else process.env.NEXT_PUBLIC_SITE_URL = ORIGINAL
})

const base = (over: Partial<CampsiteDetail> = {}): CampsiteDetail =>
  ({
    id: "1",
    slug: "kas-kamp",
    name: "Kaş Kamp",
    kind: "CAMP_SITE",
    lat: 36.2,
    lng: 29.6,
    province: { name: "Antalya", slug: "antalya" },
    district: { name: "Kaş", slug: "kas" },
    fee: "UNKNOWN",
    amenities: { water: null, electricity: null, shower: null, toilet: null, pets: null, nearSea: null, forested: null },
    tentsAllowed: null,
    caravansAllowed: null,
    ratingAvg: null,
    ratingCount: 0,
    reviewCount: 0,
    stayCount: 0,
    coverPhotoUrl: null,
    description: null,
    address: null,
    website: null,
    phone: null,
    photos: [],
    ...over,
  }) as unknown as CampsiteDetail

type J = Record<string, unknown>

describe("absoluteUrl", () => {
  it("tabanı birleştirir, çift eğik çizgi üretmez", () => {
    expect(absoluteUrl("/kamp/x")).toBe("https://ornek.test/kamp/x")
    expect(absoluteUrl("kamp/x")).toBe("https://ornek.test/kamp/x")
    expect(absoluteUrl("https://cdn.test/a.jpg")).toBe("https://cdn.test/a.jpg")
  })
})

describe("campgroundJsonLd", () => {
  it("bilinmeyenleri yazmaz", () => {
    const j = campgroundJsonLd(base()) as J
    expect(j["@type"]).toBe("Campground")
    expect(j.url).toBe("https://ornek.test/kamp/kas-kamp")
    for (const k of ["isAccessibleForFree", "petsAllowed", "amenityFeature", "aggregateRating", "image", "description", "telephone", "sameAs"]) {
      expect(j).not.toHaveProperty(k)
    }
    expect(j.address).toEqual({ "@type": "PostalAddress", addressCountry: "TR", addressRegion: "Antalya", addressLocality: "Kaş" })
  })

  it("bilinen alanları yazar", () => {
    const j = campgroundJsonLd(
      base({
        fee: "FREE",
        amenities: { water: true, electricity: false, shower: null, toilet: null, pets: false, nearSea: null, forested: null },
        ratingAvg: 4.26,
        ratingCount: 3,
        coverPhotoUrl: "/img/a.jpg",
        description: " Güzel ",
        website: "https://tesis.test",
        phone: "+90 242",
        address: "Sahil yolu",
      }),
    ) as J
    expect(j.isAccessibleForFree).toBe(true)
    expect(j.petsAllowed).toBe(false)
    expect(j.amenityFeature).toEqual([
      { "@type": "LocationFeatureSpecification", name: "Su", value: true },
      { "@type": "LocationFeatureSpecification", name: "Elektrik", value: false },
    ])
    expect(j.aggregateRating).toEqual({ "@type": "AggregateRating", ratingValue: 4.3, reviewCount: 3, bestRating: 5, worstRating: 1 })
    expect(j.image).toEqual(["https://ornek.test/img/a.jpg"])
    expect(j.description).toBe("Güzel")
    expect(j.sameAs).toEqual(["https://tesis.test"])
    expect((j.address as J).streetAddress).toBe("Sahil yolu")
  })

  it("PAID → isAccessibleForFree false; puan yoksa aggregateRating yok", () => {
    const j = campgroundJsonLd(base({ fee: "PAID", ratingAvg: 0, ratingCount: 0 })) as J
    expect(j.isAccessibleForFree).toBe(false)
    expect(j).not.toHaveProperty("aggregateRating")
  })

  it("adsız kampta görünen ad kuralını kullanır", () => {
    const j = campgroundJsonLd(base({ name: "İsimsiz kamp alanı" })) as J
    expect(j.name).toBe("Kaş'ta kamp alanı")
  })

  it("javascript: gibi web sitelerini sameAs'e koymaz", () => {
    expect(campgroundJsonLd(base({ website: "javascript:alert(1)" }))).not.toHaveProperty("sameAs")
  })
})

describe("breadcrumb / itemList / forum", () => {
  it("breadcrumb sıra numarası ve mutlak URL", () => {
    const j = breadcrumbJsonLd([
      { name: "Ana sayfa", path: "/" },
      { name: "Kamp alanları", path: "/kamp-alanlari" },
    ]) as J
    expect(j.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Ana sayfa", item: "https://ornek.test/" },
      { "@type": "ListItem", position: 2, name: "Kamp alanları", item: "https://ornek.test/kamp-alanlari" },
    ])
  })

  it("itemList", () => {
    const j = itemListJsonLd(["/kamp/a", "/kamp/b"]) as J
    expect(j.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, url: "https://ornek.test/kamp/a" },
      { "@type": "ListItem", position: 2, url: "https://ornek.test/kamp/b" },
    ])
  })

  it("forum konusu: silinmiş üye URL'siz", () => {
    const j = forumTopicJsonLd({
      title: "Soru",
      path: "/forum/genel/soru",
      author: { name: "Silinmiş üye", path: null },
      publishedAt: "2026-01-01T00:00:00.000Z",
      replyCount: 4,
    }) as J
    expect(j["@type"]).toBe("DiscussionForumPosting")
    expect(j.author).toEqual({ "@type": "Person", name: "Silinmiş üye" })
    expect((j.interactionStatistic as J).userInteractionCount).toBe(4)
    expect(forumTopicJsonLd({ title: "x", path: "/f", author: { name: "A", path: "/u/a" }, publishedAt: "", replyCount: 0 })).toMatchObject({
      author: { url: "https://ornek.test/u/a" },
    })
  })
})
