import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { placeKeywords } from "@/lib/seo/keywords"

import { FeaturedCamps } from "@/components/places/featured-camps"
import { PlaceFaq } from "@/components/places/place-faq"
import { parsePlacePage, PLACE_PAGE_SIZE, PlaceView } from "@/components/places/place-page"
import { SHARE_IMAGE } from "@/lib/seo/share-image"
import { listBlogPostsByProvince } from "@/lib/services/blog"
import { listTopicsByProvince } from "@/lib/services/forum"
import { getFeaturedCamps, getProvincePage, placeDetailSentence, placeFaq, placeMetaDescription, placeSummarySentence, provinceLocative } from "@/lib/services/places"
import { formatCount } from "@/lib/ui/campsite-format"

/** Bilinmeyen il/ilçe için gerçek 404 (params üstte await edilir); bu yüzden rota bilinçli olarak engelleyici. */
export const instant = false

export async function generateMetadata({ params, searchParams }: PageProps<"/kamp-alanlari/[il]">): Promise<Metadata> {
  const { il } = await params
  const data = await getProvincePage(il)
  if (!data) return { title: "Kamp alanı bulunamadı", robots: { index: false, follow: false } }
  const page = parsePlacePage((await searchParams).sayfa)
  const { name } = data.province
  const base = `/kamp-alanlari/${data.province.slug}`
  const pages = Math.max(1, Math.ceil(data.summary.total / PLACE_PAGE_SIZE))
  const suffix = page > 1 ? ` – sayfa ${page}` : ""
  const title = `${name} kamp alanları: ${formatCount(data.summary.total)} kamp ve karavan alanı${suffix}`
  const description = placeMetaDescription(placeSummarySentence(name, data.summary, provinceLocative(name)), page > 1 ? "" : placeDetailSentence(data.summary, data.districts)) + suffix
  const canonical = page > 1 ? `${base}?sayfa=${page}` : base
  return {
    title,
    description,
    keywords: placeKeywords(name, data.summary),
    alternates: { canonical },
    openGraph: { type: "website", locale: "tr_TR", siteName: "Campinly", title, description, url: canonical, images: [SHARE_IMAGE] },
    robots: data.summary.total >= 1 && page <= pages ? { index: true, follow: true } : { index: false, follow: true },
  }
}

export default async function ProvincePage({ params, searchParams }: PageProps<"/kamp-alanlari/[il]">) {
  const { il } = await params
  const data = await getProvincePage(il)
  if (!data) notFound()
  const { province, summary, districts } = data
  // Ek bölümler yalnızca ilk sayfada: sayfalanmış adreslerde aynı içerik tekrarlanmasın
  const firstPage = parsePlacePage((await searchParams).sayfa) === 1
  const [topics, posts, featured] = await Promise.all([
    listTopicsByProvince(province.slug, 5),
    listBlogPostsByProvince(province.slug),
    firstPage ? getFeaturedCamps(province.slug) : [],
  ])
  return (
    <>
      <PlaceView
        path={`/kamp-alanlari/${province.slug}`}
        heading={`${province.name} kamp alanları`}
        provinceSlug={province.slug}
        provinceName={province.name}
        name={province.name}
        summary={summary}
        detail={placeDetailSentence(summary, districts)}
        guides={posts}
        related={districts}
        relatedTitle="İlçeye göre göz at"
        searchParams={searchParams}
        featured={<FeaturedCamps camps={featured} />}
      />
      {firstPage ? <PlaceFaq items={placeFaq(province.name, summary, districts)} /> : null}
      {topics.length > 0 ? (
        <section aria-labelledby="forumda-bu-il" className="px-safe mx-auto w-full max-w-6xl pb-10">
          <h2 id="forumda-bu-il" className="text-[0.9375rem] font-semibold text-muted-foreground">
            Forumda bu il
          </h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {topics.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/forum/${t.categorySlug}/${t.slug}`}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border bg-card px-3.5 py-1.5 text-[0.9375rem] font-medium transition-[background-color,transform,translate,scale] duration-150 ease-out-strong outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97]"
                >
                  {t.title}
                  <span className="rounded-full bg-secondary px-1.5 py-0.5 font-mono text-[0.6875rem] tabular-nums">{formatCount(t.replyCount)} yanıt</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  )
}
