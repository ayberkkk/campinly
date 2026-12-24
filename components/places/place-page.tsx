import Link from "next/link"
import { Suspense, type ReactNode } from "react"
import { Map as MapIcon, SlidersHorizontal } from "lucide-react"

import { CampCard, CampCardSkeleton } from "@/components/campsite/camp-card"
import { ListPagination } from "@/components/campsite/list-pagination"
import { PlaceProvinceMap } from "@/components/places/province-map"
import { Breadcrumbs, type Crumb } from "@/components/seo/breadcrumbs"
import { JsonLd } from "@/components/seo/json-ld"
import { Skeleton } from "@/components/ui/skeleton"
import { buttonVariants } from "@/components/ui/button"
import { breadcrumbJsonLd, itemListJsonLd } from "@/lib/seo/jsonld"
import { placeSummarySentence, provinceLocative, type PlaceSummary } from "@/lib/services/places"
import { searchCampsites } from "@/lib/services/campsites"
import { formatCount } from "@/lib/ui/campsite-format"
import { cn } from "@/lib/utils"

export const PLACE_PAGE_SIZE = 24

export function parsePlacePage(v: string | string[] | undefined): number {
  const n = Number.parseInt(Array.isArray(v) ? v[0] : (v ?? ""), 10)
  return Number.isFinite(n) && n >= 1 && n <= 10_000 ? n : 1
}

type Links = { name: string; slug: string; count: number }[]

export type PlaceViewProps = {
  /** Sayfanın yolu (sayfalama tabanı), ör. /kamp-alanlari/antalya/kas */
  path: string
  heading: string
  provinceSlug: string
  districtSlug?: string
  provinceName: string
  name: string
  summary: PlaceSummary
  /** Kayıtlı bilgiden ikinci paragraf (placeDetailSentence); boşsa yazılmaz */
  detail?: string
  /** Bu ille ilgili blog yazıları */
  guides?: { slug: string; title: string }[]
  /** İl sayfasında alt ilçeler; ilçe sayfasında kardeş ilçeler */
  related: Links
  relatedTitle: string
  searchParams: Promise<Record<string, string | string[] | undefined>>
  /** İlçe bağlantıları ile kamp listesi arasına giren ek bölüm */
  featured?: ReactNode
}

export function PlaceView(p: PlaceViewProps) {
  const isDistrict = Boolean(p.districtSlug)
  const crumbs: (Crumb & { path: string })[] = [
    { name: "Ana sayfa", href: "/", path: "/" },
    { name: "Kamp alanları", href: "/kamp-alanlari", path: "/kamp-alanlari" },
    ...(isDistrict
      ? [
          { name: p.provinceName, href: `/kamp-alanlari/${p.provinceSlug}`, path: `/kamp-alanlari/${p.provinceSlug}` },
          { name: p.name, path: p.path },
        ]
      : [{ name: p.name, path: p.path }]),
  ]
  const sentence = placeSummarySentence(p.name, p.summary, provinceLocative(p.name))
  const filterQs = new URLSearchParams({ il: p.provinceSlug, ...(p.districtSlug ? { ilce: p.districtSlug } : {}) }).toString()
  const mapQs = filterQs
  return (
    <div className="px-safe mx-auto w-full max-w-6xl py-6 md:py-10">
      <JsonLd data={breadcrumbJsonLd(crumbs.map((c) => ({ name: c.name, path: c.path })))} />
      <Breadcrumbs items={crumbs.map((c) => ({ name: c.name, href: c.href }))} />
      <header className="mt-3 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="max-w-[62ch]">
          <h1 className="text-title font-bold text-primary">{p.heading}</h1>
          <p className="mt-2 text-pretty text-muted-foreground">{sentence}</p>
          {p.detail ? <p className="mt-2 text-pretty text-muted-foreground">{p.detail}</p> : null}
          {p.guides?.length ? (
            <ul className="mt-2">
              {p.guides.map((g) => (
                <li key={g.slug}>
                  <Link href={`/blog/${g.slug}`} className="inline-flex min-h-11 items-center rounded-sm font-semibold text-primary underline decoration-primary/40 underline-offset-4 outline-none hover:decoration-primary focus-visible:ring-3 focus-visible:ring-ring/50">
                    {g.title}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {!isDistrict ? (
          <Suspense fallback={null}>
            <PlaceProvinceMap slug={p.provinceSlug} />
          </Suspense>
        ) : null}
      </header>

      <div className="mt-5 flex flex-wrap gap-2">
        <Link href={`/harita?${mapQs}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
          <MapIcon aria-hidden="true" className="size-4" />
          {isDistrict ? "Bu ilçeyi haritada gör" : "Bu ilde haritada gör"}
        </Link>
        <Link href={`/kamp-alanlari?${filterQs}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
          <SlidersHorizontal aria-hidden="true" className="size-4" />
          Filtrele
        </Link>
      </div>

      {p.related.length > 0 ? (
        <nav aria-labelledby="yakin-yerler" className="mt-6">
          <h2 id="yakin-yerler" className="text-[0.9375rem] font-semibold text-muted-foreground">
            {p.relatedTitle}
          </h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {isDistrict ? (
              <li>
                <Link href={`/kamp-alanlari/${p.provinceSlug}`} className="inline-flex h-11 items-center rounded-full px-3 text-[0.9375rem] font-semibold text-primary underline decoration-primary/40 underline-offset-4 outline-none hover:decoration-primary focus-visible:ring-3 focus-visible:ring-ring/50">
                  Tüm {p.provinceName}
                </Link>
              </li>
            ) : null}
            {p.related.map((d) => (
              <li key={d.slug}>
                <Link
                  href={`/kamp-alanlari/${p.provinceSlug}/${d.slug}`}
                  className="inline-flex h-11 items-center gap-2 rounded-full border bg-card pr-3 pl-3.5 text-[0.9375rem] font-medium transition-[background-color,transform,translate,scale] duration-150 ease-out-strong outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97]"
                >
                  {d.name}
                  <span className="rounded-full bg-secondary px-1.5 py-0.5 font-mono text-[0.6875rem] tabular-nums">{formatCount(d.count)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {p.featured}

      <Suspense fallback={<ListFallback />}>
        <PlaceList path={p.path} il={p.provinceSlug} ilce={p.districtSlug} searchParams={p.searchParams} />
      </Suspense>
    </div>
  )
}

function ListFallback() {
  return (
    <div role="status" aria-label="Kamp alanları yükleniyor" className="mt-6">
      <Skeleton className="h-7 w-40" />
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i}>
            <CampCardSkeleton />
          </li>
        ))}
      </ul>
    </div>
  )
}

async function PlaceList({ path, il, ilce, searchParams }: { path: string; il: string; ilce?: string; searchParams: PlaceViewProps["searchParams"] }) {
  const page = parsePlacePage((await searchParams).sayfa)
  const result = await searchCampsites({ il, ilce, sort: "rating", page, pageSize: PLACE_PAGE_SIZE })
  const pages = Math.max(1, Math.ceil(result.total / PLACE_PAGE_SIZE))
  const hrefFor = (n: number) => (n > 1 ? `${path}?sayfa=${n}` : path)
  if (result.items.length === 0) {
    return (
      <div className="mt-8 rounded-xl border border-dashed p-6 text-center">
        <p className="font-display text-lg font-semibold">Bu sayfada gösterilecek kamp alanı yok</p>
        <Link href={path} className={buttonVariants({ variant: "outline", className: "mt-3" })}>
          İlk sayfaya dön
        </Link>
      </div>
    )
  }
  return (
    <section aria-labelledby="alan-listesi" className="mt-6">
      <JsonLd data={itemListJsonLd(result.items.map((c) => `/kamp/${c.slug}`))} />
      <h2 id="alan-listesi" className="text-lg font-semibold">
        Kamp ve karavan alanları{pages > 1 ? ` · sayfa ${result.page} / ${pages}` : ""}
      </h2>
      <ul className={cn("mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3")}>
        {result.items.map((c, i) => (
          <li key={c.id} className="flex">
            <CampCard item={c} priority={i < 3} className="w-full" />
          </li>
        ))}
      </ul>
      <ListPagination page={result.page} pages={pages} hrefFor={hrefFor} />
    </section>
  )
}
