import type { Metadata } from "next"
import { cacheLife } from "next/cache"
import { connection } from "next/server"
import { Suspense } from "react"

import { RouteForm } from "@/components/route/route-form"
import { RouteResults } from "@/components/route/route-results"
import { JsonLd } from "@/components/seo/json-ld"
import { degradeCache } from "@/lib/cache/read-fallback"
import { breadcrumbJsonLd } from "@/lib/seo/jsonld"
import { SHARE_IMAGE } from "@/lib/seo/share-image"
import { listRouteProvinces, planRoute } from "@/lib/services/route"
import { parseRouteParams } from "@/lib/services/route-params"

const TITLE = "Rota üzerindeki kamp alanları"
const DESCRIPTION = "Başlangıç ve varış ilini seç; kuş uçuşu hat boyunca yakındaki kamp ve karavan alanlarını kilometre sırasıyla gör."

export async function generateMetadata({ searchParams }: PageProps<"/rota">): Promise<Metadata> {
  const bare = Object.keys(await searchParams).length === 0
  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: "/rota" },
    openGraph: { type: "website", locale: "tr_TR", siteName: "Campinly", title: TITLE, description: DESCRIPTION, url: "/rota", images: [SHARE_IMAGE] },
    // Parametreli rotalar dizine girmez; yalın sayfa girer
    robots: bare ? { index: true, follow: true } : { index: false, follow: true },
  }
}

async function getProvinceOptions() {
  "use cache"
  try {
    const out = await listRouteProvinces()
    cacheLife("hours")
    return out
  } catch (err) {
    degradeCache("route-provinces", err)
    return []
  }
}

export default function RoutePage({ searchParams }: PageProps<"/rota">) {
  return (
    <div className="px-safe mx-auto w-full max-w-6xl py-6 md:py-10">
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: "Ana sayfa", path: "/" },
            { name: "Rota", path: "/rota" },
          ]),
        ]}
      />
      <header>
        <h1 className="text-title font-bold text-balance text-primary">{TITLE}</h1>
        <p className="mt-1.5 max-w-[60ch] text-pretty text-muted-foreground">{DESCRIPTION}</p>
      </header>
      <Suspense fallback={<div aria-hidden="true" className="mt-5 h-96 animate-pulse rounded-2xl bg-muted md:h-64" />}>
        <RouteContent searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function RouteContent({ searchParams }: { searchParams: PageProps<"/rota">["searchParams"] }) {
  // Her istekte canlı sorgu (kamp listesiyle aynı gerekçe)
  await connection()
  const parsed = parseRouteParams(await searchParams)
  const [provinces, plan] = await Promise.all([getProvinceOptions(), parsed.status === "ok" ? planRoute(parsed.query) : null])
  const error = parsed.status === "invalid" ? parsed.message : parsed.status === "ok" && !plan ? "Seçtiğin illerden birini tanıyamadık. Listeden yeniden seç." : null
  const f = parsed.form
  return (
    <>
      <div className="mt-5">
        {/* key: adres değişince (geri/ileri) alanlar yeni değerlerle kurulur */}
        <RouteForm key={JSON.stringify(f)} provinces={provinces} values={f} />
      </div>
      {error ? (
        <p role="alert" className="mt-4 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 font-medium">
          {error}
        </p>
      ) : null}
      {plan ? (
        <RouteResults plan={plan} widthKm={f.widthKm} filtered={Boolean(f.tents || f.caravans || f.free)} />
      ) : !error ? (
        <p className="mt-6 text-sm text-muted-foreground">Kuş uçuşu hat boyunca; gerçek yol farklı olabilir. Bağlantıyı paylaşırsan aynı rota açılır.</p>
      ) : null}
    </>
  )
}
