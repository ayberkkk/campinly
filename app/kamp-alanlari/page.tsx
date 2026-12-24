import type { Metadata } from "next"
import { cacheLife } from "next/cache"
import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"
import { Map as MapIcon, Rows3, X } from "lucide-react"
import { listKeywords } from "@/lib/seo/keywords"

import { CampCard } from "@/components/campsite/camp-card"
import { ListFilterButton, ListNearButton } from "@/components/campsite/list-controls"
import { ListPagination } from "@/components/campsite/list-pagination"
import { ListSkeleton } from "@/components/campsite/list-skeleton"
import { buttonVariants } from "@/components/ui/button"
import { JsonLd } from "@/components/seo/json-ld"
import { breadcrumbJsonLd, itemListJsonLd } from "@/lib/seo/jsonld"
import { SHARE_IMAGE } from "@/lib/seo/share-image"
import { degradeCache } from "@/lib/cache/read-fallback"
import { listProvincesWithCounts, parseCampsiteFilters, searchCampsites, serializeCampsiteFilters, type CampsiteFilters } from "@/lib/services/campsites"
import { DISTRICT_INDEX_MIN, getDistrictPage, getProvincePage } from "@/lib/services/places"
import { AMENITY_META, formatCount, SORT_LABEL } from "@/lib/ui/campsite-format"
import type { ProvinceCount, SortKey } from "@/lib/ui/campsite-types"
import { regionBySlug } from "@/lib/geo/regions"
import { MONTH_NAMES } from "@/lib/open-months"
import { activeFilterCount, filtersFromSearch, filtersToParams } from "@/lib/ui/filter-params"
import { cn } from "@/lib/utils"

type SP = Record<string, string | string[] | undefined>

async function getProvinces(): Promise<ProvinceCount[]> {
  "use cache"
  try {
    const out = await listProvincesWithCounts()
    cacheLife("hours")
    return out
  } catch (err) {
    degradeCache("provinces", err)
    return []
  }
}


/** Bağlantı üretimi: sunucunun ayrıştırdığı TÜM parametreler (yaricap, boyut, bbox dahil) korunur; yalnızca istenen değişir. */
function hrefFor(base: CampsiteFilters, change: (f: CampsiteFilters) => CampsiteFilters = (f) => f, page?: number) {
  const f: CampsiteFilters = { ...change({ ...base }), page: undefined }
  if (page && page > 1) f.page = page
  const qs = serializeCampsiteFilters(f).toString()
  return qs ? `/kamp-alanlari?${qs}` : "/kamp-alanlari"
}

export async function generateMetadata({ searchParams }: PageProps<"/kamp-alanlari">): Promise<Metadata> {
  const sp = await searchParams
  const f = filtersFromSearch(sp)
  let il: string | undefined
  if (f.il) il = (await getProvinces().catch(() => [])).find((p) => p.slug === f.il)?.name
  const onlyIl = Boolean(f.il) && !f.ilce && activeFilterCount({ ...f, il: undefined }) === 0 && !sp.sayfa && !sp.yakin && !sp.sirala
  const onlyIlIlce = Boolean(f.il) && Boolean(f.ilce) && activeFilterCount({ ...f, il: undefined, ilce: undefined }) === 0 && !sp.sayfa && !sp.yakin && !sp.sirala
  const plain = activeFilterCount(f) === 0 && !sp.sayfa && !sp.yakin && !sp.sirala
  // Canonical yalnızca gerçekten var olan (ilçede indekslenebilir) sayfaya işaret eder
  let canonical = "/kamp-alanlari"
  let known = !f.il
  if (onlyIl && f.il) {
    const pg = await getProvincePage(f.il).catch(() => null)
    known = Boolean(pg)
    if (pg) canonical = `/kamp-alanlari/${pg.province.slug}`
  } else if (onlyIlIlce && f.il && f.ilce) {
    const dg = await getDistrictPage(f.il, f.ilce).catch(() => null)
    known = Boolean(dg)
    if (dg && dg.summary.total >= DISTRICT_INDEX_MIN) canonical = `/kamp-alanlari/${dg.province.slug}/${dg.district.slug}`
  } else if (f.il) {
    known = Boolean(il)
  }
  const title = il ? `${il} kamp alanları ve karavan parkları` : "Türkiye kamp alanları ve karavan parkları"
  const description = il
    ? `${il} ilindeki kamp ve karavan alanları: ücret, olanaklar ve kampçı puanlarıyla.`
    : "Türkiye'deki kamp ve karavan alanları: ücret, olanak ve puana göre süz, haritada gör."
  return {
    title,
    description,
    keywords: listKeywords(il),
    alternates: { canonical },
    openGraph: { type: "website", locale: "tr_TR", siteName: "Campinly", title, description, url: canonical, images: [SHARE_IMAGE] },
    // Süzülmüş/sayfalanmış görünümler dizine girmez; il sayfası ve ana liste girer
    robots: known && (plain || onlyIl || onlyIlIlce) ? { index: true, follow: true } : { index: false, follow: true },
  }
}

export default function CampsiteListPage({ searchParams }: PageProps<"/kamp-alanlari">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <ListContent searchParams={searchParams} />
    </Suspense>
  )
}

async function ListContent({ searchParams }: { searchParams: Promise<SP> }) {
  // Liste her istekte canlı sorgulanır; prerender sırasında DB sürücüsü (SCRAM) rastgele değer okumasın
  await connection()
  const sp = await searchParams
  const ui = filtersFromSearch(sp)
  const server = parseCampsiteFilters(sp)
  const near = server.near ?? null
  const [result, provinces] = await Promise.all([searchCampsites(server), getProvinces().catch(() => [] as ProvinceCount[])])
  const { items, total, page, pageSize } = result
  const pages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)))
  const province = ui.il ? provinces.find((p) => p.slug === ui.il) : undefined
  const sort: SortKey = (ui.sort && (ui.sort !== "distance" || near) ? ui.sort : near ? "distance" : "rating")
  const nFilters = activeFilterCount(ui)

  const chips: { label: string; drop: (f: CampsiteFilters) => CampsiteFilters }[] = []
  if (ui.il) chips.push({ label: province?.name ?? ui.il, drop: (f) => ({ ...f, il: undefined, ilce: undefined }) })
  const region = regionBySlug(ui.region)
  if (region) chips.push({ label: region.name, drop: (f) => ({ ...f, region: undefined }) })
  if (ui.tents) chips.push({ label: "Çadır", drop: (f) => ({ ...f, tents: undefined }) })
  if (ui.caravans) chips.push({ label: "Karavan", drop: (f) => ({ ...f, caravans: undefined }) })
  if (ui.fee) chips.push({ label: ui.fee === "free" ? "Ücretsiz" : "Ücretli", drop: (f) => ({ ...f, fee: undefined }) })
  for (const a of ui.amenities) chips.push({ label: AMENITY_META[a].label, drop: (f) => ({ ...f, amenities: (f.amenities ?? []).filter((x) => x !== a) }) })
  if (ui.minRating) chips.push({ label: `${ui.minRating}+ puan`, drop: (f) => ({ ...f, minRating: undefined }) })
  if (ui.openMonth) chips.push({ label: ui.openMonth === "now" ? "Bu ay açık" : `${MONTH_NAMES[ui.openMonth - 1]} ayında açık`, drop: (f) => ({ ...f, openMonth: undefined }) })
  if (ui.q) chips.push({ label: `“${ui.q}”`, drop: (f) => ({ ...f, q: undefined }) })

  const mapQs = filtersToParams(ui).toString()
  const sortKeys: SortKey[] = near ? ["distance", "rating", "reviews", "name"] : ["rating", "reviews", "name"]

  return (
    <div className="px-safe mx-auto w-full max-w-6xl py-6 md:py-10">
      {/* Yalnızca dizine giren yalın liste; süzülmüş ve sayfalanmış görünümler noindex */}
      {nFilters === 0 && !near && page === 1 && items.length > 0 ? (
        <JsonLd
          data={[
            breadcrumbJsonLd([
              { name: "Ana sayfa", path: "/" },
              { name: "Kamp alanları", path: "/kamp-alanlari" },
            ]),
            itemListJsonLd(items.map((c) => `/kamp/${c.slug}`)),
          ]}
        />
      ) : null}
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-title font-bold text-primary">{province || region ? `${(province ?? region)!.name} kamp alanları` : "Kamp alanları"}</h1>
          <p className="mt-1.5 text-muted-foreground" aria-live="polite">
            <span className="font-semibold text-foreground tabular-nums">{formatCount(total)}</span> alan
            {near && sort === "distance" ? " · sana yakın olandan başlayarak" : ""}
            {pages > 1 ? ` · sayfa ${page} / ${pages}` : ""}
          </p>
        </div>
        {/* Liste ↔ harita */}
        <div role="group" aria-label="Görünüm" className="inline-flex w-fit rounded-full bg-secondary p-1">
          <span aria-current="page" className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-3.5 text-[0.9375rem] font-semibold text-primary-foreground">
            <Rows3 aria-hidden="true" className="size-4" />
            Liste
          </span>
          <Link
            href={mapQs ? `/harita?${mapQs}` : "/harita"}
            className="inline-flex h-11 items-center gap-2 rounded-full px-3.5 text-[0.9375rem] font-semibold text-muted-foreground transition-[background-color,color,transform,translate,scale] duration-150 ease-out-strong outline-none hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97]"
          >
            <MapIcon aria-hidden="true" className="size-4" />
            Harita
          </Link>
        </div>
      </header>

      <div className="mt-5 flex flex-wrap items-start gap-2">
        <Suspense fallback={<div className="h-11 w-36 rounded-full bg-muted" aria-hidden="true" />}>
          <ListFilterButton provinces={provinces} />
        </Suspense>
        <Suspense fallback={<div className="h-11 w-44 rounded-full bg-muted" aria-hidden="true" />}>
          <ListNearButton active={Boolean(near)} />
        </Suspense>
      </div>

      {chips.length > 0 ? (
        <ul aria-label="Etkin filtreler" className="mt-3 flex flex-wrap gap-2">
          {chips.map((c) => (
            <li key={c.label}>
              <Link
                href={hrefFor(server, c.drop)}
                className="inline-flex h-11 items-center gap-1.5 rounded-full border border-primary/40 bg-accent pr-2.5 pl-3.5 text-[0.9375rem] font-medium text-accent-foreground transition-[border-color,transform,translate,scale] duration-150 ease-out-strong outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97]"
              >
                {c.label}
                <X aria-hidden="true" className="size-4" />
                <span className="sr-only"> filtresini kaldır</span>
              </Link>
            </li>
          ))}
          {nFilters > 1 ? (
            <li>
              <Link href={hrefFor(server, (f) => ({ near: f.near, bbox: f.bbox, pageSize: f.pageSize, sort: f.sort }))} className="inline-flex h-11 items-center rounded-lg px-2 text-[0.9375rem] font-semibold text-primary underline decoration-primary/40 underline-offset-4 outline-none hover:decoration-primary focus-visible:ring-3 focus-visible:ring-ring/50">
                Hepsini temizle
              </Link>
            </li>
          ) : null}
        </ul>
      ) : null}

      {/* Bölmeli denetim: tek satır; çok dar ekranda yatay kayar */}
      <nav aria-label="Sıralama" className="mt-4 flex w-full overflow-x-auto rounded-full bg-secondary p-1 sm:w-fit [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {sortKeys.map((k) => (
          <Link
            key={k}
            href={hrefFor(server, (f) => ({ ...f, sort: k }))}
            aria-current={sort === k ? "true" : undefined}
            className={cn(
              "inline-flex h-11 flex-auto shrink-0 items-center justify-center rounded-full px-3 text-sm font-semibold whitespace-nowrap outline-none transition-[background-color,color,scale] duration-150 ease-out-strong focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset active:scale-[0.97] sm:px-4",
              sort === k ? "bg-card text-foreground shadow-[0_1px_4px_oklch(0.2_0.03_160/0.18)]" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {SORT_LABEL[k]}
          </Link>
        ))}
      </nav>

      {items.length === 0 ? (
        <div className="relative isolate mt-6 overflow-hidden rounded-2xl border border-dashed bg-card px-6 py-14 text-center">
          <h2 className="font-display text-2xl font-semibold text-balance">Bu aramada kamp alanı bulunamadı</h2>
          <p className="mx-auto mt-2 max-w-[44ch] text-muted-foreground">
            Filtreleri biraz gevşetmeyi dene. Eksik bir yer biliyorsan bize önerebilirsin.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {nFilters > 0 ? (
              <Link href="/kamp-alanlari" className={buttonVariants({ size: "lg" })}>
                Filtreleri temizle
              </Link>
            ) : null}
            <Link href="/harita" className={buttonVariants({ variant: "outline", size: "lg" })}>
              Haritaya dön
            </Link>
          </div>
        </div>
      ) : (
        <>
        <h2 className="sr-only">Sonuçlar</h2>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((c, i) => (
            <li key={c.id} className="flex">
              <CampCard item={c} priority={i < 3} className="w-full" />
            </li>
          ))}
        </ul>
        </>
      )}

      <ListPagination page={page} pages={pages} hrefFor={(n) => hrefFor(server, (f) => ({ ...f, sort }), n)} />
    </div>
  )
}
