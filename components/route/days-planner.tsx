import Link from "next/link"
import { MoonStar } from "lucide-react"

import { DayChips } from "@/components/route/days-chips"
import type { RouteDay, RouteDayStop } from "@/lib/services/route-days"
import type { RouteForm } from "@/lib/services/route-params"

const kmFmt = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 })

const link = "rounded-sm font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"

/** `data-goto`: listedeki karta gider (RouteView yakalar); `data-camp`: haritada vurgu. */
function Stop({ stop, main = false }: { stop: RouteDayStop; main?: boolean }) {
  return (
    <div data-camp={stop.slug} className="flex items-center justify-between gap-x-3 rounded-lg data-[active]:bg-accent">
      <p className="min-w-0 flex-1 py-1">
        <Link href={`/kamp/${stop.slug}`} prefetch={false} className={main ? `${link} font-display text-lg leading-tight` : `${link} text-[0.9375rem]`}>
          {stop.name}
        </Link>
        <span className="ml-2 text-[0.8125rem] whitespace-nowrap text-muted-foreground tabular-nums">{kmFmt.format(stop.km)}. km</span>
      </p>
      <button
        type="button"
        data-goto={stop.slug}
        className="inline-flex h-11 shrink-0 cursor-pointer items-center rounded-full px-2 text-sm font-semibold text-primary outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        Listede gör<span className="sr-only">: {stop.name}</span>
      </button>
    </div>
  )
}

/** `coveredKm`: sonuç kesildiyse listenin ulaştığı son km (sonrası için "kamp yok" denmez). */
export function DayPlanner({ values, days, coveredKm }: { values: RouteForm; days: RouteDay[]; coveredKm?: number }) {
  return (
    <section aria-labelledby="gun-plani" className="mb-8">
      <h3 id="gun-plani" className="font-display text-xl font-semibold text-balance">
        Günde kaç km?
      </h3>
      <DayChips values={values} />
      {days.length === 1 ? <p className="mt-3 text-sm text-muted-foreground">Bu rota seçtiğin günlük mesafeyle tek günde biter; geceleme durağı gerekmiyor.</p> : null}
      {days.length > 1 ? (
        <>
          <p className="mt-3 text-sm text-muted-foreground">
            Mesafeler kuş uçuşu hat üzerindendir; gerçek yol daha uzun olur. Günleri yol süresine göre kısaltman gerekebilir.
          </p>
          <ol className="mt-3 grid gap-3">
            {days.map((d, i) => {
              const last = i === days.length - 1
              return (
                <li key={d.day} className="rounded-2xl bg-card p-4 shadow-[0_0_0_1px_oklch(0.2_0.03_160/0.05),0_8px_24px_-12px_oklch(0.2_0.03_160/0.22)]">
                  <h4 className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
                    <span className="font-display text-lg font-semibold text-primary">Gün {d.day}</span>
                    <span className="text-sm text-muted-foreground">
                      {kmFmt.format(d.fromKm)}–{kmFmt.format(d.toKm)} km
                    </span>
                  </h4>
                  {last ? (
                    <p className="mt-1 text-[0.9375rem]">Varış noktasında biter.</p>
                  ) : d.stop ? (
                    <div className="mt-2">
                      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        <MoonStar aria-hidden="true" className="size-4 text-primary" />
                        Gece
                      </p>
                      <Stop stop={d.stop} main />
                      {d.alternatives.length ? (
                        <div className="mt-1 border-t pt-1">
                          <p className="pt-1 text-[0.8125rem] text-muted-foreground">Alternatif</p>
                          {d.alternatives.map((a) => (
                            <Stop key={a.slug} stop={a} />
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <p className="mt-2 rounded-xl bg-secondary px-3 py-2 text-sm">
                      {coveredKm !== undefined && d.toKm > coveredKm
                        ? "Liste bu noktadan sonrasını kapsamıyor; genişliği azaltıp yeniden dene."
                        : "Bu aralıkta uygun kamp yok. Genişliği artırmayı, süzgeçleri kaldırmayı ya da günlük km'yi değiştirmeyi dene."}
                    </p>
                  )}
                </li>
              )
            })}
          </ol>
        </>
      ) : null}
    </section>
  )
}
