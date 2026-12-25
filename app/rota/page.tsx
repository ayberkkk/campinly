import type { Metadata } from "next"
import { cacheLife } from "next/cache"
import { connection } from "next/server"
import { Suspense } from "react"

import { RouteMapDataProvider } from "@/components/route/map-context"
import { RouteForm } from "@/components/route/route-form"
import { RouteResults } from "@/components/route/route-results"
import { RoutePending, RouteShell } from "@/components/route/route-shell"
import { RouteSuggestions } from "@/components/route/route-suggestions"
import { JsonLd } from "@/components/seo/json-ld"
import { degradeCache } from "@/lib/cache/read-fallback"
import { breadcrumbJsonLd } from "@/lib/seo/jsonld"
import { SHARE_IMAGE } from "@/lib/seo/share-image"
import { listRouteProvinces, listRouteSuggestions, planRoute } from "@/lib/services/route"
import { planRouteDays } from "@/lib/services/route-days"
import { sliceRoute } from "@/lib/services/route-geometry"
import { parseRouteParams } from "@/lib/services/route-params"
import { formatCount } from "@/lib/ui/campsite-format"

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

async function getSuggestions() {
  "use cache"
  try {
    const out = await listRouteSuggestions()
    cacheLife("hours")
    return out
  } catch (err) {
    degradeCache("route-suggestions", err)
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
  const [provinces, suggestions, plan] = await Promise.all([getProvinceOptions(), getSuggestions(), parsed.status === "ok" ? planRoute(parsed.query) : null])
  const error = parsed.status === "invalid" ? parsed.message : parsed.status === "ok" && !plan ? "Seçtiğin illerden birini tanıyamadık. Listeden yeniden seç." : null
  const f = parsed.form
  // Ekrandaki rota önerilerde tekrar edilmesin
  const others = plan ? suggestions.filter((s) => s.from !== f.from || s.to !== f.to || s.via !== f.via) : suggestions
  // Gün planı tek kez hesaplanır: hem liste hem harita kullanır
  const days = plan && f.gunluk ? planRouteDays(plan, f.gunluk) : []
  const announcement = plan ? `${plan.points.map((p) => p.name).join(" → ")}: ${formatCount(plan.camps.length)} kamp alanı bulundu.` : ""
  return (
    <RouteShell announcement={announcement}>
      <div className="mt-5">
        <RouteForm provinces={provinces} values={f} applied={Boolean(plan)} />
      </div>
      <RoutePending>
        {error ? (
          <p id="rota-hata" tabIndex={-1} role="alert" className="mt-4 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 font-medium">
            {error}
          </p>
        ) : null}
        {plan ? (
          <RouteMapDataProvider data={{ segments: sliceRoute(plan.line, plan.totalKm), days, widthKm: f.widthKm }}>
            <RouteResults plan={plan} values={f} days={days} />
          </RouteMapDataProvider>
        ) : !error ? (
          <p className="mt-4 text-sm text-muted-foreground">Kuş uçuşu hat; gerçek yol farklı olabilir. Bağlantıyı paylaşırsan aynı rota açılır.</p>
        ) : null}
        <RouteSuggestions items={plan ? others.slice(0, 6) : others} compact={Boolean(plan)} />
      </RoutePending>
    </RouteShell>
  )
}
