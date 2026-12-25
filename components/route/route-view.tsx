"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { Map as MapIcon, X } from "lucide-react"

import { RouteMapLazy } from "@/components/route/route-map-lazy"
import type { RouteMapProps } from "@/components/route/route-map"
import { scrollBehavior, useActiveCamp, useRouteNav } from "@/components/route/route-shell"
import { cn } from "@/lib/utils"

const DESKTOP = "(min-width: 64rem)"

function subscribe(cb: () => void) {
  const m = window.matchMedia(DESKTOP)
  m.addEventListener("change", cb)
  return () => m.removeEventListener("change", cb)
}

/** Kartı görünür yap (kapalı "daha göster" içindeyse aç), odağı ona ver. */
function reveal(slug: string) {
  const el = document.getElementById(`kamp-${slug}`)
  if (!el) return
  const details = el.closest("details")
  if (details) details.open = true
  el.scrollIntoView({ behavior: scrollBehavior(), block: "start" })
  el.focus({ preventScroll: true })
}

const campOf = (t: EventTarget) => (t as Element).closest<HTMLElement>("[data-camp]")?.dataset.camp ?? null

/**
 * Sonuç yerleşimi: geniş ekranda zaman çizelgesi + yapışkan harita; darda yapışkan özet çubuğu ve açılıp kapanan harita
 * (açılana kadar MapLibre indirilmez). Kartların üzerine gelmek/odaklanmak pini, pine dokunmak kartı öne çıkarır.
 */
export function RouteView({ map, summary, children }: { map: RouteMapProps; summary: { title: string; meta: string }; children: React.ReactNode }) {
  const desktop = useSyncExternalStore(subscribe, () => window.matchMedia(DESKTOP).matches, () => false)
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [active, setActive] = useActiveCamp()
  const { pending } = useRouteNav()
  const root = useRef<HTMLDivElement>(null)
  const mapBox = useRef<HTMLDivElement>(null)
  const [segment, setSegment] = useState<number | null>(null)

  // Kaydırma takibi: yapışkan alanın hemen altındaki okuma çizgisinden geçen km dilimi haritada vurgulanır
  useEffect(() => {
    const el = root.current
    if (!el) return
    let observer: IntersectionObserver | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    const seen = new Set<Element>()
    const observe = () => {
      observer?.disconnect()
      seen.clear()
      const box = mapBox.current
      const stick = desktop || !box ? 72 : 132 + box.offsetHeight
      const read = Math.round(Math.min(stick + 150, window.innerHeight - 40))
      observer = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (e.isIntersecting) seen.add(e.target)
            else seen.delete(e.target)
          }
          clearTimeout(timer)
          timer = setTimeout(() => {
            const first = [...seen][0]
            setSegment(first ? Number(first.id.slice(3)) : null)
          }, 120)
        },
        { rootMargin: `-${read}px 0px -${Math.max(0, window.innerHeight - read - 1)}px 0px` }
      )
      for (const li of el.querySelectorAll('li[id^="km-"]')) observer.observe(li)
    }
    observe()
    window.addEventListener("resize", observe)
    return () => {
      clearTimeout(timer)
      observer?.disconnect()
      window.removeEventListener("resize", observe)
    }
  }, [map.camps, desktop, open])

  useEffect(() => {
    const el = root.current
    if (!el) return
    for (const n of el.querySelectorAll("[data-active]")) n.removeAttribute("data-active")
    if (active) for (const n of el.querySelectorAll(`[data-camp="${CSS.escape(active)}"]`)) n.setAttribute("data-active", "")
  }, [active])

  return (
    <div
      ref={root}
      data-map={open ? "open" : "closed"}
      className="mt-5 scroll-mt-(--route-head) [--route-head:4.5rem] [--route-stick:calc(var(--route-head)+3.75rem)] data-[map=open]:[--route-stick:calc(var(--route-head)+3.75rem+max(38dvh,18rem))] max-lg:[@media(max-height:32rem)]:data-[map=open]:[--route-stick:calc(var(--route-head)+3.75rem)] lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:items-start lg:gap-6 lg:[--route-stick:var(--route-head)] lg:data-[map=open]:[--route-stick:var(--route-head)]"
    >
      <div className="sticky top-(--route-head) z-30 flex h-15 items-center gap-3 rounded-2xl border bg-card px-3 shadow-[0_8px_24px_-16px_oklch(0.2_0.03_160/0.35)] lg:hidden">
        <p className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[0.9375rem] font-semibold">{summary.title}</span>
          <span className="block truncate text-[0.8125rem] text-muted-foreground tabular-nums">{summary.meta}</span>
        </p>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="rota-harita"
          onClick={() => {
            setOpen((o) => !o)
            setMounted(true)
            // Açılan harita ekranda kalsın: çubuk üste yapışmadıysa oraya kaydır
            if (!open) requestAnimationFrame(() => root.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" }))
          }}
          className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground outline-none transition-[scale] duration-150 ease-out-strong focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97]"
        >
          {open ? <X aria-hidden="true" className="size-4" /> : <MapIcon aria-hidden="true" className="size-4" />}
          {open ? "Haritayı gizle" : "Haritayı göster"}
        </button>
      </div>

      <div
        id="rota-harita"
        ref={mapBox}
        className={cn(
          // Alçak ekranda (yatay telefon) harita yapışmaz: listeye yer kalsın
          "z-20 bg-background max-lg:sticky max-lg:top-[calc(var(--route-head)+3.75rem)] max-lg:h-[38dvh] max-lg:min-h-72 max-lg:pt-2 max-lg:[@media(max-height:32rem)]:static lg:sticky lg:top-(--route-head) lg:col-start-2 lg:row-start-1 lg:h-[min(44rem,calc(100dvh-6rem))] lg:min-h-96",
          !open && "max-lg:hidden"
        )}
      >
        {desktop || mounted ? <RouteMapLazy {...map} onPick={reveal} activeSegment={segment} /> : <div className="size-full rounded-2xl border bg-secondary" />}
      </div>

      <div
        className={cn("min-w-0 transition-opacity duration-150 lg:col-start-1 lg:row-start-1", pending === "filter" && "opacity-55")}
        onPointerOver={(e) => e.pointerType === "mouse" && setActive(campOf(e.target))}
        onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
        onFocus={(e) => setActive(campOf(e.target))}
        onClick={(e) => {
          const slug = (e.target as Element).closest<HTMLElement>("[data-goto]")?.dataset.goto
          if (slug) reveal(slug)
        }}
      >
        {children}
      </div>
    </div>
  )
}
