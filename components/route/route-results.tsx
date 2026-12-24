import { CampCard } from "@/components/campsite/camp-card"
import { RouteMapLazy } from "@/components/route/route-map-lazy"
import type { RouteCamp, RoutePlan } from "@/lib/services/route"
import { groupBySegment } from "@/lib/services/route-segments"
import { formatCount } from "@/lib/ui/campsite-format"
import { campTitle } from "@/lib/ui/display-name"

/** Dilim başına açıkta görünen kart; kalanı `<details>` içinde (uzun rotada sayfa taşmasın). */
const VISIBLE = 6
const kmFmt = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 })

function CampGrid({ camps }: { camps: RouteCamp[] }) {
  return (
    <ol className="grid gap-x-4 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
      {camps.map((c) => (
        <li key={c.item.id} className="flex min-w-0 flex-col gap-1.5">
          <p className="px-1 text-sm text-muted-foreground tabular-nums">
            <span className="font-semibold text-foreground">{kmFmt.format(c.alongKm)}. km</span> · hattan {c.offKm < 1 ? "1 km'den yakın" : `${kmFmt.format(c.offKm)} km uzakta`}
          </p>
          <CampCard item={c.item} className="w-full flex-1" />
        </li>
      ))}
    </ol>
  )
}

export function RouteResults({ plan, widthKm, filtered }: { plan: RoutePlan; widthKm: number; filtered: boolean }) {
  const segments = groupBySegment(plan.camps, plan.totalKm)
  const stops = plan.points.map((p) => ({ name: p.name, lng: p.lng, lat: p.lat }))
  return (
    <section aria-labelledby="rota-sonuc" className="mt-8">
      <h2 id="rota-sonuc" className="font-display text-2xl font-bold text-balance text-primary md:text-3xl">
        {plan.points.map((p) => p.name).join(" → ")}
      </h2>
      <p className="mt-1.5 text-muted-foreground" role="status">
        Yaklaşık <span className="font-semibold text-foreground tabular-nums">{kmFmt.format(plan.totalKm)} km</span> kuş uçuşu hat · {widthKm} km içinde{" "}
        <span className="font-semibold text-foreground tabular-nums">{formatCount(plan.camps.length)}</span> kamp alanı
      </p>
      <p className="mt-1 text-sm text-muted-foreground">Kuş uçuşu hat boyunca; gerçek yol farklı olabilir. Kilometreler illerin orta noktasından ölçülür.</p>
      {plan.truncated ? <p className="mt-1 text-sm font-semibold">Çok fazla sonuç var; hattın başından itibaren ilk {formatCount(plan.camps.length)} alan gösteriliyor. Genişliği azaltmayı dene.</p> : null}

      <div className="mt-5">
        <RouteMapLazy
          line={plan.line}
          stops={stops}
          camps={plan.camps.map((c) => ({ slug: c.item.slug, title: campTitle(c.item).title, lng: c.item.lng, lat: c.item.lat, free: c.item.fee === "FREE" }))}
        />
      </div>

      {segments.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed bg-card px-6 py-12 text-center">
          <h3 className="font-display text-xl font-semibold text-balance">Bu hat boyunca kayıtlı kamp alanı bulamadık</h3>
          <p className="mx-auto mt-2 max-w-[44ch] text-muted-foreground">
            {filtered ? "Süzgeçleri kaldırmayı ya da genişliği artırmayı dene." : "Genişliği artırmayı ya da bir uğrak ili eklemeyi dene."}
          </p>
        </div>
      ) : (
        <>
          {segments.length > 1 ? (
            <nav aria-label="Kilometre dilimleri" className="mt-5">
              <ul className="flex flex-wrap gap-2">
                {segments.map((s) => (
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
          {segments.map((s) => (
            <section key={s.fromKm} id={`km-${s.fromKm}`} aria-labelledby={`km-${s.fromKm}-baslik`} className="mt-9 scroll-mt-24">
              <h3 id={`km-${s.fromKm}-baslik`} className="mb-4 flex flex-wrap items-baseline gap-x-2 border-b pb-2 font-display text-xl font-semibold tabular-nums">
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
            </section>
          ))}
        </>
      )}
    </section>
  )
}
