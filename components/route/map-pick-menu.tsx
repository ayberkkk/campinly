"use client"

import { useEffect, useRef, useState } from "react"
import { X } from "lucide-react"

import { provinceAtAction, type PickedProvince } from "@/components/route/map-actions"
import { useRouteNav } from "@/components/route/route-shell"
import { cn } from "@/lib/utils"

type Role = "nereden" | "ugrak" | "nereye"
const ACTIONS: { role: Role; label: string }[] = [
  { role: "nereden", label: "Buradan başla" },
  { role: "ugrak", label: "Uğrak yap" },
  { role: "nereye", label: "Buraya git" },
]

/** Seçilen ili adresteki role yazar; diğer parametreler korunur, çakışan uçlar yer değiştirir. */
function pickHref(search: string, role: Role, slug: string) {
  const p = new URLSearchParams(search)
  if (role === "ugrak") p.set("ugrak", slug)
  else {
    const other: Role = role === "nereden" ? "nereye" : "nereden"
    const before = p.get(role)
    if (p.get(other) === slug && before) p.set(other, before)
    p.set(role, slug)
    if (p.get("ugrak") === p.get("nereden") || p.get("ugrak") === p.get("nereye")) p.delete("ugrak")
  }
  return `/rota?${p}`
}

const item =
  "flex h-11 w-full cursor-pointer items-center rounded-lg px-3 text-left text-[0.9375rem] font-semibold outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-45 disabled:hover:bg-transparent"

/** `docked`: alçak haritada alta yanaşan yatay düzen. */
export function MapPickMenu({ lat, lng, docked, onClose }: { lat: number; lng: number; docked: boolean; onClose: () => void }) {
  const { navigate } = useRouteNav()
  const [province, setProvince] = useState<PickedProvince | null>(null)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let stale = false
    root.current?.focus({ preventScroll: true })
    provinceAtAction({ lat, lng })
      .catch((): PickedProvince => ({ ok: false, reason: "error", message: "İl şu an bulunamadı. Tekrar dene." }))
      .then((r) => !stale && setProvince(r))
    return () => {
      stale = true
    }
  }, [lat, lng])

  // İl gelince ilk eyleme odaklan (menü hâlâ odaktaysa)
  useEffect(() => {
    if (province?.ok && document.activeElement === root.current) root.current?.querySelector<HTMLButtonElement>("[data-role]:not(:disabled)")?.focus({ preventScroll: true })
  }, [province])

  const params = new URLSearchParams(window.location.search)
  const slug = province?.ok ? province.slug : null

  return (
    <div
      ref={root}
      role="dialog"
      aria-label="Bu noktayı rotaya ekle"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return
        e.stopPropagation()
        onClose()
      }}
      className={cn("rounded-xl border bg-card p-1.5 font-sans text-foreground shadow-[0_12px_32px_-12px_oklch(0.2_0.03_160/0.45)] outline-none", docked ? "w-full" : "w-48")}
    >
      <div className="flex items-center justify-between gap-1 pl-2">
        <p role="status" className="min-w-0 py-1 font-display text-base leading-tight font-semibold">
          {province === null ? "İl bulunuyor…" : province.ok ? province.name : province.message}
        </p>
        <button type="button" aria-label="Kapat" onClick={onClose} className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50">
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      {province && !province.ok ? null : (
        <div className={cn("grid", docked && "grid-cols-3 gap-1")}>
          {ACTIONS.map(({ role, label }) => (
            <button
              key={role}
              type="button"
              data-role={role}
              // Zaten o roldeyse ya da uğrak bir uçla aynıysa anlamsız
              disabled={!slug || params.get(role) === slug || (role === "ugrak" && (params.get("nereden") === slug || params.get("nereye") === slug))}
              onClick={() => {
                if (!slug) return
                onClose()
                navigate(pickHref(window.location.search, role, slug), "route")
              }}
              className={cn(item, docked && "justify-center bg-secondary px-1 text-center text-[0.8125rem] leading-tight")}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
