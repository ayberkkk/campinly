"use client"

import { useRouteNav } from "@/components/route/route-shell"
import { routeHref } from "@/lib/services/route-geometry"
import { DAILY_KM, withGunluk, type RouteForm } from "@/lib/services/route-params"

/** "Günde kaç km?": adres `gunluk` ile güncellenir, sayfa yenilenmez. */
export function DayChips({ values }: { values: RouteForm }) {
  const { navigate } = useRouteNav()
  return (
    <div role="group" aria-labelledby="gun-plani" className="mt-3 grid grid-cols-5 gap-1.5 sm:flex sm:gap-2">
      {[undefined, ...DAILY_KM].map((v) => (
        <button
          key={v ?? 0}
          type="button"
          aria-pressed={values.gunluk === v}
          onClick={() => {
            if (values.gunluk !== v) navigate(withGunluk(routeHref(values), v), "filter")
          }}
          className="inline-flex h-11 cursor-pointer items-center justify-center rounded-full border bg-background text-sm sm:px-4 sm:text-[0.9375rem] font-semibold whitespace-nowrap tabular-nums outline-none transition-[background-color,border-color,scale] duration-150 ease-out-strong focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97] aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
        >
          {v ? `${v} km` : "Kapalı"}
        </button>
      ))}
    </div>
  )
}
