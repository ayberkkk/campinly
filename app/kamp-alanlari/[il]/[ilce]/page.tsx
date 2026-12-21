import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { placeKeywords } from "@/lib/seo/keywords"

import { parsePlacePage, PLACE_PAGE_SIZE, PlaceView } from "@/components/places/place-page"
import { SHARE_IMAGE } from "@/lib/seo/share-image"
import { getDistrictPage, placeDetailSentence, placeMetaDescription, placeSummarySentence, provinceLocative } from "@/lib/services/places"
import { formatCount } from "@/lib/ui/campsite-format"

/** Bilinmeyen il/ilçe için gerçek 404 (params üstte await edilir); bu yüzden rota bilinçli olarak engelleyici. */
export const instant = false

export async function generateMetadata({ params, searchParams }: PageProps<"/kamp-alanlari/[il]/[ilce]">): Promise<Metadata> {
  const { il, ilce } = await params
  const data = await getDistrictPage(il, ilce)
  if (!data || data.summary.total === 0) return { title: "Kamp alanı bulunamadı", robots: { index: false, follow: false } }
  const page = parsePlacePage((await searchParams).sayfa)
  const { name } = data.district
  const base = `/kamp-alanlari/${data.province.slug}/${data.district.slug}`
  const pages = Math.max(1, Math.ceil(data.summary.total / PLACE_PAGE_SIZE))
  const suffix = page > 1 ? ` – sayfa ${page}` : ""
  const title = `${name} kamp alanları (${data.province.name}): ${formatCount(data.summary.total)} alan${suffix}`
  const description = placeMetaDescription(placeSummarySentence(name, data.summary, provinceLocative(name)), page > 1 ? "" : placeDetailSentence(data.summary)) + suffix
  const canonical = page > 1 ? `${base}?sayfa=${page}` : base
  return {
    title,
    description,
    keywords: placeKeywords(name, data.summary, data.province.name),
    alternates: { canonical },
    openGraph: { type: "website", locale: "tr_TR", siteName: "Campinly", title, description, url: canonical, images: [SHARE_IMAGE] },
    robots: data.summary.total >= 3 && page <= pages ? { index: true, follow: true } : { index: false, follow: true },
  }
}

export default async function DistrictPage({ params, searchParams }: PageProps<"/kamp-alanlari/[il]/[ilce]">) {
  const { il, ilce } = await params
  const data = await getDistrictPage(il, ilce)
  if (!data || data.summary.total === 0) notFound()
  const { province, district, summary, siblings } = data
  return (
    <PlaceView
      path={`/kamp-alanlari/${province.slug}/${district.slug}`}
      heading={`${district.name} kamp alanları (${province.name})`}
      provinceSlug={province.slug}
      districtSlug={district.slug}
      provinceName={province.name}
      name={district.name}
      summary={summary}
      detail={placeDetailSentence(summary)}
      related={siblings}
      relatedTitle={`${province.name} ilindeki diğer ilçeler`}
      searchParams={searchParams}
    />
  )
}
