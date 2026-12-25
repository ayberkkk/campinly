"use client"

import Link from "next/link"

import { useRouteNav } from "@/components/route/route-shell"
import type { RouteSuggestionStats } from "@/lib/services/route"
import { miniRoute, routeHref } from "@/lib/services/route-geometry"
import { DEFAULT_ROUTE_WIDTH } from "@/lib/services/route-params"
import { formatCount } from "@/lib/ui/campsite-format"

const kmFmt = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 })

/** Hattın gerçek biçimi: başlangıç dolu nokta, varış sarı nokta. */
function Trail({ line }: { line: [number, number][] }) {
  const pts = miniRoute(line, 96, 56, 8)
  const [a, b] = [pts[0]!, pts[pts.length - 1]!]
  return (
    <svg viewBox="0 0 96 56" width="96" height="56" aria-hidden="true" className="shrink-0">
      <polyline points={pts.join(" ")} fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 5" />
      <circle cx={a[0]} cy={a[1]} r="4.5" fill="var(--primary)" />
      <circle cx={b[0]} cy={b[1]} r="4.5" fill="var(--ember)" stroke="var(--primary)" strokeWidth="1.5" />
    </svg>
  )
}

export function RouteSuggestions({ items, compact = false }: { items: RouteSuggestionStats[]; compact?: boolean }) {
  const { navigate } = useRouteNav()
  if (!items.length) return null
  return (
    <section aria-labelledby="rota-oneri" className="mt-10">
      <h2 id="rota-oneri" className="font-display text-2xl font-semibold text-balance text-primary">
        {compact ? "Başka bir rota dene" : "Önerilen rotalar"}
      </h2>
      {compact ? null : <p className="mt-1 text-sm text-muted-foreground">Kamp sayıları hattın iki yanında {DEFAULT_ROUTE_WIDTH} km için; uzunluklar yaklaşık kuş uçuşu.</p>}
      <ul className={compact ? "mt-3 flex flex-wrap gap-2" : "mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"}>
        {items.map((s) => {
          const href = routeHref({ from: s.from, via: s.via, to: s.to, widthKm: DEFAULT_ROUTE_WIDTH })
          const names = s.names.join(" → ")
          const click = (e: React.MouseEvent) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
            e.preventDefault()
            navigate(href, "route")
          }
          return (
            <li key={href} className="flex min-w-0">
              {compact ? (
                <Link
                  href={href}
                  prefetch={false}
                  onClick={click}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-secondary px-4 py-1.5 text-sm font-semibold outline-none transition-[background-color,scale] duration-150 ease-out-strong hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97]"
                >
                  {names}
                  <span className="font-normal whitespace-nowrap text-muted-foreground tabular-nums">{formatCount(s.count)} kamp</span>
                </Link>
              ) : (
                <Link
                  href={href}
                  prefetch={false}
                  onClick={click}
                  className="flex w-full flex-col gap-3 rounded-2xl bg-card p-4 shadow-[0_0_0_1px_oklch(0.2_0.03_160/0.05),0_8px_24px_-12px_oklch(0.2_0.03_160/0.22)] outline-none transition-[box-shadow,scale] duration-150 ease-out-strong focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.99] [@media(hover:hover)]:hover:shadow-[0_0_0_1px_oklch(0.2_0.03_160/0.07),0_14px_32px_-12px_oklch(0.2_0.03_160/0.34)]"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block text-[0.8125rem] text-muted-foreground">{s.title}</span>
                      <span className="mt-1 block font-display text-lg leading-tight font-semibold text-balance">{names}</span>
                    </span>
                    <Trail line={s.line} />
                  </span>
                  <span className="mt-auto flex items-center gap-2 text-sm">
                    <span className="inline-flex h-7 items-center rounded-full bg-accent px-2.5 font-semibold text-accent-foreground tabular-nums">{formatCount(s.count)} kamp</span>
                    <span className="text-muted-foreground tabular-nums">≈ {kmFmt.format(s.totalKm)} km</span>
                  </span>
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
