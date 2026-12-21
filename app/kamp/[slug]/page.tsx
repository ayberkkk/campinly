import type { Metadata } from "next"
import Link from "next/link"
import { notFound, permanentRedirect } from "next/navigation"
import { cache, Suspense } from "react"
import { MapPin, Navigation } from "lucide-react"
import { campKeywords } from "@/lib/seo/keywords"

import { CampActionBar } from "@/components/campsite/action-bar"
import { CampCard } from "@/components/campsite/camp-card"
import { CampStatus } from "@/components/campsite/camp-status"
import { GoogleBox } from "@/components/campsite/google-box"
import { FavoriteProvider } from "@/components/campsite/camp-status-buttons"
import { CopyCoords } from "@/components/campsite/copy-coords"
import {
  AmenitiesSection,
  Breadcrumb,
  InfoCard,
  PhotoArea,
  PhotoInvite,
  RatingSection,
  ReviewsSection,
  SectionHeading,
  SourceNote,
  TopicsSection,
} from "@/components/campsite/detail-sections"
import { VerifiedOwnerChip } from "@/components/campsite/owner-line"
import { JsonLd } from "@/components/seo/json-ld"
import { MiniMapLazy } from "@/components/campsite/mini-map-lazy"
import { CampIcon } from "@/components/icons/camp-icons"
import { buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { isCampIndexable } from "@/lib/seo/camp-index"
import { SHARE_IMAGE } from "@/lib/seo/share-image"
import { breadcrumbJsonLd, campgroundJsonLd } from "@/lib/seo/jsonld"
import { getCampsiteBySlug } from "@/lib/services/campsites"
import { directionsLinks, googleMapsUrl } from "@/lib/ui/directions"
import { campTitle } from "@/lib/ui/display-name"
import { AMENITY_META, AMENITY_ORDER, FEE_LABEL, formatCoords, formatCoordsDecimal, formatRating, KIND_LABEL, placeLabel } from "@/lib/ui/campsite-format"
import { cn } from "@/lib/utils"

const load = cache(getCampsiteBySlug)

export async function generateMetadata({ params }: PageProps<"/kamp/[slug]">): Promise<Metadata> {
  const { slug } = await params
  const r = await load(slug)
  if (r.type !== "found") return { title: "Kamp alanı bulunamadı", robots: { index: false, follow: false } }
  const c = r.campsite
  const place = placeLabel(c)
  const { title: name, unnamed } = campTitle(c)
  const kind = KIND_LABEL[c.kind].toLocaleLowerCase("tr")
  const have = AMENITY_ORDER.filter((a) => c.amenities[a] === true).map((a) => AMENITY_META[a].label.toLocaleLowerCase("tr"))
  const bits = [
    // Adsız kampın üretilmiş adı türü zaten içerir ("Kemer'de kamp alanı")
    unnamed ? `${name}${c.province ? `, ${c.province.name}` : ""}.` : `${name}${place ? `, ${place}` : ""} ${kind}.`,
    c.fee === "FREE" ? "Ücretsiz." : c.fee === "PAID" ? "Ücretli." : null,
    have.length ? `Olanaklar: ${have.slice(0, 5).join(", ")}.` : null,
    c.ratingAvg !== null && c.ratingCount > 0 ? `Kampçı puanı ${formatRating(c.ratingAvg)}/5 (${c.ratingCount} puan).` : null,
  ].filter(Boolean)
  const title = unnamed ? `${name} (${c.province?.name ?? "Türkiye"})` : place ? `${name}, ${c.province?.name ?? place}: ${kind}` : `${name}: ${kind}`
  return {
    title,
    description: bits.join(" "),
    keywords: campKeywords({ name, unnamed, kind, free: c.fee === "FREE", province: c.province, district: c.district }),
    alternates: { canonical: `/kamp/${c.slug}` },
    robots: isCampIndexable(c) ? undefined : { index: false, follow: true },
    openGraph: { type: "website", locale: "tr_TR", siteName: "Campinly", images: [SHARE_IMAGE], title: `${name} | Campinly`, description: bits.join(" "), url: `/kamp/${c.slug}` },
  }
}

export default function CampsiteDetailPage({ params }: PageProps<"/kamp/[slug]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <Detail params={params} />
    </Suspense>
  )
}

async function Detail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const r = await load(slug)
  if (r.type === "notFound") notFound()
  if (r.type === "redirect") permanentRedirect(`/kamp/${r.slug}`)
  const c = r.campsite

  const free = c.fee === "FREE"
  const maps = directionsLinks({ lat: c.lat, lng: c.lng, name: campTitle(c).title })
  const routeHref = googleMapsUrl({ lat: c.lat, lng: c.lng })
  const KindIcon = c.kind === "CARAVAN_SITE" ? "caravan" : "tent"

  return (
    <FavoriteProvider slug={c.slug}>
    <JsonLd
      data={[
        campgroundJsonLd(c),
        breadcrumbJsonLd([
          { name: "Ana sayfa", path: "/" },
          { name: "Kamp alanları", path: "/kamp-alanlari" },
          ...(c.province ? [{ name: c.province.name, path: `/kamp-alanlari/${c.province.slug}` }] : []),
          ...(c.province && c.district ? [{ name: c.district.name, path: `/kamp-alanlari/${c.province.slug}/${c.district.slug}` }] : []),
          { name: campTitle(c).title, path: `/kamp/${c.slug}` },
        ]),
      ]}
    />
    <article className="max-md:pb-20">
      <header className="relative isolate overflow-hidden border-b bg-secondary/50">
        <div className="px-safe mx-auto max-w-6xl pt-3 pb-7 md:pb-10">
          <Breadcrumb c={c} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex h-8 items-center gap-1.5 rounded-full border bg-card px-3 text-sm font-semibold">
              <CampIcon name={KindIcon} className="size-4 text-primary" />
              {KIND_LABEL[c.kind]}
            </span>
            <span
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-semibold",
                free ? "bg-ember text-ember-foreground" : "border bg-card"
              )}
            >
              <CampIcon name={free ? "free" : "fee"} className="size-4" />
              {FEE_LABEL[c.fee]}
            </span>
            {c.verifiedOwner ? <VerifiedOwnerChip /> : null}
          </div>
          <h1 className="mt-3 max-w-[22ch] text-[clamp(2.125rem,1.4rem+3.6vw,3.75rem)] leading-[1.04] font-bold tracking-tight text-primary">
            {campTitle(c).title}
          </h1>
          {placeLabel(c) ? <p className="mt-2 text-lg text-muted-foreground">{placeLabel(c)}</p> : null}
          {campTitle(c).unnamed ? (
            <p className="mt-1 max-w-[52ch] text-sm text-muted-foreground">
              Bu alanın adı kayıtlı değil; bulunduğu yere göre adlandırdık.{" "}
              <Link href={`/kamp/${c.slug}/bilgi`} className="prose-link">Adını biliyorsan bize yaz</Link>.
            </p>
          ) : null}

          {/* Birincil eylem: noktayı Google Haritalar'da aç (konum izni gerekmez). Yol tarifi, Apple ve Yandex ikincil; mobilde tarif alt çubukta. */}
          <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <a href={maps[0].href} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "lg" })}>
              <MapPin aria-hidden="true" data-icon="inline-start" />
              Google Haritalar&apos;da aç
              <span className="sr-only"> (yeni sekmede açılır)</span>
            </a>
            <a href={routeHref} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "lg", variant: "secondary", className: "max-md:hidden" })}>
              <Navigation aria-hidden="true" data-icon="inline-start" />
              Yol tarifi
              <span className="sr-only"> (Google Haritalar, yeni sekmede açılır)</span>
            </a>
            <p className="flex flex-wrap items-center gap-x-1 text-[0.9375rem] text-muted-foreground">
              <span>Diğer haritalar:</span>
              {maps.slice(1).map((l, i) => (
                <span key={l.id} className="inline-flex items-center gap-1">
                  {i > 0 ? <span aria-hidden="true" className="hidden sm:inline">·</span> : null}
                  <a href={l.href} target="_blank" rel="noopener noreferrer" className="prose-link inline-flex min-h-11 items-center px-1">
                    {l.label}
                    <span className="sr-only"> (yeni sekmede açılır)</span>
                  </a>
                </span>
              ))}
            </p>
          </div>

          {/* Koordinat ikincil: tek satır, soluk; kopyalamak için düğme */}
          <div className="flex flex-wrap items-center gap-x-1 gap-y-0">
            <CampIcon name="crosshair" className="size-4 shrink-0 text-muted-foreground" />
            <p className="font-mono text-[0.8125rem] text-muted-foreground">
              {formatCoordsDecimal(c.lat, c.lng)}
              <span className="hidden sm:inline"> · {formatCoords(c.lat, c.lng)}</span>
            </p>
            <CopyCoords value={formatCoordsDecimal(c.lat, c.lng)} className="h-11 px-2 text-[0.8125rem]" />
          </div>
          <div className="mt-2 min-h-10">
            <Suspense fallback={<Skeleton className="h-10 w-72 max-w-full rounded-full" />}>
              <CampStatus id={c.id} slug={c.slug} />
            </Suspense>
          </div>
        </div>
      </header>

      <div className="px-safe mx-auto max-w-6xl py-6 md:py-10">
        <PhotoArea c={c} />

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
          <aside aria-label="Konum ve iletişim" className="flex flex-col gap-4 max-lg:order-first lg:order-2 lg:sticky lg:top-20 lg:self-start">
            <MiniMapLazy id={c.id} slug={c.slug} name={c.name} kind={c.kind} fee={c.fee} rating={c.ratingAvg} lat={c.lat} lng={c.lng} />
            <InfoCard c={c} />
          </aside>

          <div className="flex min-w-0 flex-col gap-10 lg:order-1">
            {c.description ? (
              <section aria-labelledby="hakkinda-baslik">
                <SectionHeading id="hakkinda-baslik">Bu alan hakkında</SectionHeading>
                <p className="max-w-[68ch] text-[1.0625rem] leading-[1.7] whitespace-pre-line">{c.description}</p>
              </section>
            ) : null}
            <RatingSection c={c} />
            <AmenitiesSection c={c} />
            <PhotoInvite c={c} />
            <ReviewsSection c={c} />
            <Suspense fallback={null}>
              <GoogleBox id={c.id} />
            </Suspense>
            <TopicsSection c={c} />
            {c.nearby.length > 0 ? (
              <section aria-labelledby="yakin-baslik">
                <SectionHeading id="yakin-baslik">Yakındaki alanlar</SectionHeading>
                <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {c.nearby.map((n) => (
                    <li key={n.id} className="flex">
                      <CampCard item={n} compact className="w-full" />
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            <SourceNote c={c} />
          </div>
        </div>
      </div>
      <CampActionBar id={c.id} slug={c.slug} title={campTitle(c).title} directionsHref={routeHref} />
    </article>
    </FavoriteProvider>
  )
}

/** Gerçek sayfayla aynı ana ölçüler: başlık bandı, foto alanı, iki sütun. */
function DetailSkeleton() {
  return (
    <div role="status" aria-label="Kamp alanı yükleniyor">
      <div className="border-b bg-secondary/50">
        <div className="px-safe mx-auto max-w-6xl pt-3 pb-7 md:pb-10">
          <Skeleton className="h-6 w-56" />
          <Skeleton className="mt-3 h-8 w-48 rounded-full" />
          <Skeleton className="mt-3 h-14 w-4/5 max-w-xl" />
          <Skeleton className="mt-5 h-12 w-72 max-w-full rounded-lg" />
        </div>
      </div>
      <div className="px-safe mx-auto max-w-6xl py-6 md:py-10">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
          <div className="flex flex-col gap-4 max-lg:order-first lg:order-2">
            <Skeleton className="h-[17.5rem] rounded-xl" />
            <Skeleton className="h-44 rounded-xl" />
          </div>
          <div className="flex flex-col gap-4 lg:order-1">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-56 rounded-2xl" />
            <Skeleton className="h-64 rounded-2xl" />
          </div>
        </div>
      </div>
    </div>
  )
}
