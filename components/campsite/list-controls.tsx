"use client"

import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Loader2, LocateFixed, SlidersHorizontal } from "lucide-react"

import { FilterDrawer } from "@/components/map/filter-drawer"
import type { ProvinceCount } from "@/lib/ui/campsite-types"
import { activeFilterCount, filtersFromSearch, filtersToParams, roundCoord, type FilterState } from "@/lib/ui/filter-params"
import { cn } from "@/lib/utils"

const btn =
  "relative inline-flex h-11 items-center gap-2 rounded-xl border px-3.5 text-[0.9375rem] font-semibold shadow-sm transition-[background-color,transform,translate,scale] duration-150 ease-out-strong outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.96] disabled:opacity-60"

/** Liste sayfasında filtre çekmecesi: uygula = URL'yi güncelle (sunucu yeniden listeler). */
export function ListFilterButton({ provinces }: { provinces: ProvinceCount[] }) {
  const router = useRouter()
  const sp = useSearchParams()
  const [open, setOpen] = useState(false)
  const value = filtersFromSearch(sp)
  const n = activeFilterCount(value)

  const apply = (f: FilterState) => {
    const p = filtersToParams(f)
    // Konum, yarıçap, boyut ve bbox korunur
    for (const k of ["yakin", "yaricap", "boyut", "bbox"]) {
      const v = sp.get(k)
      if (v) p.set(k, v)
    }
    router.push(p.toString() ? `/kamp-alanlari?${p}` : "/kamp-alanlari")
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={cn(btn, "border-input bg-card hover:bg-accent")}>
        <SlidersHorizontal aria-hidden="true" className="size-4.5" />
        Filtreler
        {n > 0 ? (
          <span className="flex size-5 items-center justify-center rounded-full bg-ember text-xs font-bold text-ember-foreground tabular-nums">
            {n}
            <span className="sr-only"> etkin filtre</span>
          </span>
        ) : null}
      </button>
      <FilterDrawer open={open} onOpenChange={setOpen} value={value} onApply={apply} provinces={provinces} />
    </>
  )
}

/** "Yakınımdaki kamplar": konum yalnızca bu düğmeye basınca istenir; URL'ye ~1 km'ye yuvarlanmış yazılır. */
export function ListNearButton({ active }: { active: boolean }) {
  const router = useRouter()
  const sp = useSearchParams()
  const [state, setState] = useState<"idle" | "asking" | "denied" | "error">("idle")

  const go = () => {
    const p = new URLSearchParams(sp.toString())
    p.delete("sayfa")
    if (active) {
      p.delete("yakin")
      p.delete("yaricap")
      if (p.get("sirala") === "mesafe") p.delete("sirala")
      router.push(p.toString() ? `/kamp-alanlari?${p}` : "/kamp-alanlari")
      return
    }
    if (!("geolocation" in navigator)) return setState("error")
    setState("asking")
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        p.set("yakin", `${roundCoord(pos.coords.latitude)},${roundCoord(pos.coords.longitude)}`)
        p.set("sirala", "mesafe")
        setState("idle")
        router.push(`/kamp-alanlari?${p}`)
      },
      (err) => setState(err.code === err.PERMISSION_DENIED ? "denied" : "error"),
      { timeout: 12000, maximumAge: 60000 }
    )
  }

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        onClick={go}
        disabled={state === "asking"}
        aria-pressed={active}
        className={cn(btn, "border-transparent bg-ember text-ember-foreground hover:bg-[color-mix(in_oklch,var(--ember),var(--foreground)_8%)]", active && "ring-2 ring-foreground/70")}
      >
        {state === "asking" ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <LocateFixed aria-hidden="true" className="size-4" />}
        {state === "asking" ? "Konum alınıyor" : active ? "Yakınımdakiler (kapat)" : "Yakınımdaki kamplar"}
      </button>
      {state === "denied" || state === "error" ? (
        <p role="status" className="max-w-xs text-sm text-muted-foreground">
          {state === "denied"
            ? "Konum izni verilmedi, sorun değil: filtrelerle ya da il seçerek devam edebilirsin."
            : "Konumun alınamadı. Birazdan tekrar dene."}
        </p>
      ) : null}
    </div>
  )
}
