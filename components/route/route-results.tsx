import { RouteCampCard } from "@/components/route/card-route-camp"
import { DayPlanner } from "@/components/route/days-planner"
import { RouteFilters } from "@/components/route/route-filters"
import { RouteView } from "@/components/route/route-view"
import { ShareActions } from "@/components/route/share-actions"
import type { RouteCamp, RoutePlan } from "@/lib/services/route"
import { googleRouteUrl, type RouteDay } from "@/lib/services/route-days"
import { pickHighlights } from "@/lib/services/route-geometry"
import type { RouteForm } from "@/lib/services/route-params"
import { groupBySegment, SEGMENT_KM } from "@/lib/services/route-segments"
import { formatCount } from "@/lib/ui/campsite-format"
import { campTitle } from "@/lib/ui/display-name"

/** Dilim başına açıkta görünen kart; kalanı `<details>` içinde (uzun rotada sayfa taşmasın). */
const VISIBLE = 6
const kmFmt = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 })

function CampGrid({ camps }: { camps: RouteCamp[] }) {
  return (
    <ol className="grid gap-3 sm:grid-cols-2">
      {camps.map((c) => (
        <li
          key={c.item.id}
          id={`kamp-${c.item.slug}`}
          data-camp={c.item.slug}
          tabIndex={-1}
          className="flex min-w-0 scroll-mt-[calc(var(--route-stick)+3.5rem)] rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&[data-active]>article]:ring-2 [&[data-active]>article]:ring-ember"
        >
          <RouteCampCard camp={c} />
        </li>
      ))}
    </ol>
  )
}

function Highlights({ camps }: { camps: RouteCamp[] }) {
  if (!camps.length) return null
  return (
    <section aria-labelledby="one-cikan" className="mb-8 rounded-2xl bg-secondary p-3 md:p-4">
      <h3 id="one-cikan" className="px-1 font-display text-xl font-semibold text-balance">
        Bu rotada öne çıkanlar
      </h3>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {camps.map((c) => (
          <li key={c.item.id} className="flex min-w-0">
            <button
              type="button"
              data-goto={c.item.slug}
              data-camp={c.item.slug}
              className="flex w-full min-w-0 cursor-pointer flex-col gap-1 rounded-xl bg-card p-3 text-left outline-none transition-[box-shadow,scale] duration-150 ease-out-strong select-none focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.99] data-[active]:ring-2 data-[active]:ring-ember"
            >
              <span className="text-[0.8125rem] text-muted-foreground tabular-nums">
                {kmFmt.format(c.alongKm)}. km{c.item.province ? ` · ${c.item.province.name}` : ""}
              </span>
              <span className="font-display leading-tight font-semibold text-balance">{campTitle(c.item).title}</span>
              {c.note ? (
                <span className="line-clamp-2 text-sm text-muted-foreground">{c.note}</span>
              ) : (
                <span className="text-sm text-muted-foreground tabular-nums">
                  {c.item.ratingAvg} puan · {formatCount(c.item.ratingCount)} değerlendirme
                </span>
              )}
              <span className="sr-only">Listedeki karta git</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function RouteResults({ plan, values, days }: { plan: RoutePlan; values: RouteForm; days: RouteDay[] }) {
  const segments = groupBySegment(plan.camps, plan.totalKm)
  const filled = segments.filter((s) => s.camps.length > 0)
  const title = plan.points.map((p) => p.name).join(" → ")
  const count = formatCount(plan.camps.length)
  const filtered = Boolean(values.tents || values.caravans || values.free)
  // Haritadaki dilim vurgusu: kampın dilim başlangıcı (boş dilimler birleşse de km aynı kalır)
  const lastSeg = Math.max(0, Math.ceil(plan.totalKm / SEGMENT_KM) - 1)
  const maps = googleRouteUrl(plan, days)
  return (
    <section aria-labelledby="rota-sonuc" className="mt-8">
      <h2 id="rota-sonuc" tabIndex={-1} className="scroll-mt-24 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 font-display text-2xl font-bold text-balance text-primary md:text-3xl">
        {title}
      </h2>
      <p className="mt-1.5 text-muted-foreground">
        Yaklaşık <span className="font-semibold text-foreground tabular-nums">{kmFmt.format(plan.totalKm)} km</span> kuş uçuşu hat · iki yanda {values.widthKm} km içinde{" "}
        <span className="font-semibold text-foreground tabular-nums">{count}</span> kamp alanı
      </p>
      <p className="mt-1 text-sm text-muted-foreground">Kuş uçuşu hat; gerçek yol farklı olabilir. Kilometreler illerin orta noktasından ölçülür.</p>
      {plan.truncated ? <p className="mt-1 text-sm font-semibold">Çok fazla sonuç var; hattın başından itibaren ilk {count} alan gösteriliyor. Genişliği azaltmayı dene.</p> : null}
      <ShareActions title={`Campinly rota: ${title}`} mapsUrl={maps.url} waypoints={maps.waypoints} overnight={maps.stops} />
      <RouteFilters values={values} />

      <RouteView
        summary={{ title, meta: `${kmFmt.format(plan.totalKm)} km · ${count} kamp` }}
        map={{
          line: plan.line,
          corridor: plan.corridor,
          stops: plan.points.map((p) => ({ name: p.name, lng: p.lng, lat: p.lat })),
          camps: plan.camps.map(({ item, alongKm }) => ({ seg: Math.min(lastSeg, Math.floor(alongKm / SEGMENT_KM)) * SEGMENT_KM, slug: item.slug, name: campTitle(item).title, kind: item.kind, fee: item.fee, rating: item.ratingAvg, lng: item.lng, lat: item.lat })),
        }}
      >
        <div className="max-lg:mt-5">
          {plan.camps.length === 0 ? (
            <div className="rounded-2xl border border-dashed bg-card px-6 py-12 text-center">
              <h3 className="font-display text-xl font-semibold text-balance">Bu hat boyunca kayıtlı kamp alanı bulamadık</h3>
              <p className="mx-auto mt-2 max-w-[44ch] text-muted-foreground">
                {filtered ? "Süzgeçleri kaldırmayı ya da genişliği artırmayı dene." : "Genişliği artırmayı ya da bir uğrak ili eklemeyi dene."}
              </p>
            </div>
          ) : (
            <>
              <DayPlanner values={values} days={days} coveredKm={plan.truncated ? plan.camps.at(-1)?.alongKm : undefined} />
              <Highlights camps={pickHighlights(plan.camps, plan.totalKm)} />
              {filled.length > 1 ? (
                <nav aria-label="Kilometre dilimleri" className="mb-6">
                  <ul className="flex flex-wrap gap-2">
                    {filled.map((s) => (
                      <li key={s.fromKm}>
                        <a
                          href={`#km-${s.fromKm}`}
                          className="inline-flex h-11 items-center gap-1.5 rounded-full bg-secondary px-3.5 text-sm font-semibold tabular-nums outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
                        >
                          {s.fromKm}–{s.toKm} km
                          <span className="font-normal text-muted-foreground">
                            {s.camps.length}
                            <span className="sr-only"> kamp alanı</span>
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </nav>
              ) : null}
              <ol className="relative before:absolute before:top-3 before:bottom-3 before:left-[0.4375rem] before:w-0.5 before:bg-primary/25">
                {segments.map((s) =>
                  s.camps.length === 0 ? (
                    <li key={s.fromKm} className="relative pb-6 pl-7 text-sm text-muted-foreground">
                      <span aria-hidden="true" className="absolute top-1 left-0.5 size-3 rounded-full border-2 border-primary/40 bg-background" />
                      <span className="font-semibold tabular-nums">
                        {s.fromKm}–{s.toKm} km
                      </span>{" "}
                      · Bu aralıkta kamp yok
                    </li>
                  ) : (
                    <li key={s.fromKm} id={`km-${s.fromKm}`} className="scroll-mt-(--route-stick) pb-8 pl-7">
                      <h3 className="sticky top-(--route-stick) z-15 -ml-7 mb-3 flex items-baseline gap-x-2 bg-background py-2 pl-7 font-display text-xl font-semibold tabular-nums">
                        <span aria-hidden="true" className="absolute top-1/2 left-0 size-4 -translate-y-1/2 rounded-full border-[3px] border-primary bg-ember" />
                        {s.fromKm}–{s.toKm} km
                        <span className="font-sans text-sm font-normal text-muted-foreground">{formatCount(s.camps.length)} alan</span>
                      </h3>
                      <CampGrid camps={s.camps.slice(0, VISIBLE)} />
                      {s.camps.length > VISIBLE ? (
                        <details className="group/more mt-4">
                          <summary className="inline-flex h-11 cursor-pointer list-none items-center rounded-full bg-secondary px-4 text-[0.9375rem] font-semibold outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                            <span className="group-open/more:hidden">Bu dilimde {formatCount(s.camps.length - VISIBLE)} alan daha göster</span>
                            <span className="hidden group-open/more:inline">Daha az göster</span>
                          </summary>
                          <div className="mt-4">
                            <CampGrid camps={s.camps.slice(VISIBLE)} />
                          </div>
                        </details>
                      ) : null}
                    </li>
                  )
                )}
              </ol>
            </>
          )}
        </div>
      </RouteView>
    </section>
  )
}
