import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { parsePlacePage, PLACE_PAGE_SIZE, PlaceView } from "@/components/places/place-page"
import { getProvincePage, placeSummarySentence, provinceLocative } from "@/lib/services/places"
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
  const description = placeSummarySentence(name, data.summary, provinceLocative(name)).split(/(?<=\.)\s/)[0] + suffix
  const canonical = page > 1 ? `${base}?sayfa=${page}` : base
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { type: "website", locale: "tr_TR", title, description, url: canonical },
    robots: data.summary.total >= 1 && page <= pages ? { index: true, follow: true } : { index: false, follow: true },
  }
}

export default async function ProvincePage({ params, searchParams }: PageProps<"/kamp-alanlari/[il]">) {
  const { il } = await params
  const data = await getProvincePage(il)
  if (!data) notFound()
  const { province, summary, districts } = data
  return (
    <PlaceView
      path={`/kamp-alanlari/${province.slug}`}
      heading={`${province.name} kamp alanları`}
      provinceSlug={province.slug}
      provinceName={province.name}
      name={province.name}
      summary={summary}
      related={districts}
      relatedTitle="İlçeye göre göz at"
      searchParams={searchParams}
    />
  )
}
