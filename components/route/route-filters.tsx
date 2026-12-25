"use client"

import { Check } from "lucide-react"

import { useRouteNav } from "@/components/route/route-shell"
import { routeHref } from "@/lib/services/route-geometry"
import { withGunluk, type RouteForm } from "@/lib/services/route-params"

const FILTERS = [
  ["tents", "Çadır"],
  ["caravans", "Karavan"],
  ["free", "Ücretsiz"],
] as const

export function RouteFilters({ values }: { values: RouteForm }) {
  const { navigate } = useRouteNav()
  return (
    <div role="group" aria-label="Süzgeçler" className="mt-4 flex flex-wrap gap-2">
      {FILTERS.map(([key, label]) => (
        <button
          key={key}
          type="button"
          aria-pressed={Boolean(values[key])}
          onClick={() => navigate(withGunluk(routeHref({ ...values, [key]: values[key] ? undefined : true }), values.gunluk), "filter")}
          className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border bg-background px-4 text-[0.9375rem] font-semibold outline-none transition-[background-color,border-color,scale] duration-150 ease-out-strong focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97] aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
        >
          {values[key] ? <Check aria-hidden="true" className="size-4" /> : null}
          {label}
        </button>
      ))}
    </div>
  )
}
