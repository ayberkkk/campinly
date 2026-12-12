"use client"

import { useCallback, useEffect, useId, useRef, useState } from "react"
import { ArrowLeft, ArrowRight } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * Yatay kaydırıcı: CSS scroll-snap + küçük bir istemci kabuğu.
 * - Dokunmatik: yerel kaydırma. Fare: sürükleyerek kaydırma (sürükleme sonrası tıklama yutulur).
 * - Önceki/sonraki düğmeleri (sm ve üstü), uçlarda devre dışı. Klavye: bağlantılara Tab, odaklanan kart görünür alana gelir.
 * - Çocuklar `<li>` olmalıdır (liste anlamı korunur). Kart genişliği çocuğun kendi sınıfından gelir; sağdaki kart
 *   yarım görünür ve kaydırılabilirliği söyler.
 */
export function Carousel({
  label,
  header,
  prevLabel,
  nextLabel,
  children,
  trackClassName,
}: {
  label: string
  /** Soldaki başlık bloğu; okların bulunduğu satırda yer alır */
  header: React.ReactNode
  prevLabel: string
  nextLabel: string
  children: React.ReactNode
  trackClassName?: string
}) {
  const trackId = useId()
  const trackRef = useRef<HTMLUListElement>(null)
  const [edge, setEdge] = useState({ start: true, end: false })
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null)
  const suppressClick = useRef(false)

  const measure = useCallback(() => {
    const el = trackRef.current
    if (!el) return
    const max = el.scrollWidth - el.clientWidth
    setEdge((e) => {
      const next = { start: el.scrollLeft <= 4, end: el.scrollLeft >= max - 4 }
      return e.start === next.start && e.end === next.end ? e : next
    })
  }, [])

  useEffect(() => {
    const el = trackRef.current
    if (!el) return
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(measure)
    }
    el.addEventListener("scroll", onScroll, { passive: true })
    const ro = new ResizeObserver(onScroll)
    ro.observe(el)
    measure()
    return () => {
      cancelAnimationFrame(raf)
      el.removeEventListener("scroll", onScroll)
      ro.disconnect()
    }
  }, [measure])

  const scrollByPage = (dir: 1 | -1) => {
    const el = trackRef.current
    if (!el) return
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: reduced ? "auto" : "smooth" })
  }

  const arrow =
    "flex size-11 items-center justify-center rounded-full border border-input bg-background text-foreground transition-[background-color,color,transform,translate,scale,opacity] duration-150 ease-out-strong outline-none hover:bg-primary hover:text-primary-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-95 aria-disabled:pointer-events-none aria-disabled:opacity-40"

  return (
    <div role="region" aria-roledescription="carousel" aria-label={label}>
      <div className="px-safe mx-auto flex max-w-6xl items-end justify-between gap-4">
        <div className="min-w-0 flex-1">{header}</div>
        <div className="hidden shrink-0 gap-2 sm:flex">
          <button type="button" aria-label={prevLabel} aria-controls={trackId} aria-disabled={edge.start} onClick={() => !edge.start && scrollByPage(-1)} className={arrow}>
            <ArrowLeft aria-hidden="true" className="size-5" />
          </button>
          <button type="button" aria-label={nextLabel} aria-controls={trackId} aria-disabled={edge.end} onClick={() => !edge.end && scrollByPage(1)} className={arrow}>
            <ArrowRight aria-hidden="true" className="size-5" />
          </button>
        </div>
      </div>
      <ul
        id={trackId}
        ref={trackRef}
        onDragStart={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse" || e.button !== 0) return
          drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft, moved: false }
        }}
        onPointerMove={(e) => {
          const d = drag.current
          const el = trackRef.current
          if (!d || !el) return
          const dx = e.clientX - d.x
          if (!d.moved && Math.abs(dx) > 6) {
            d.moved = true
            el.dataset.dragging = "true"
            el.setPointerCapture(e.pointerId)
          }
          if (d.moved) el.scrollLeft = d.left - dx
        }}
        onFocus={(e) => {
          // Klavye odağı kartın görünür alana gelmesini sağlar (anında; klavye eylemine animasyon yok)
          if (!(e.target as HTMLElement).matches(":focus-visible")) return
          const li = (e.target as HTMLElement).closest("li")
          if (li && li.parentElement === e.currentTarget) li.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" })
        }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={(e) => {
          if (suppressClick.current) {
            e.preventDefault()
            e.stopPropagation()
          }
        }}
        className={cn(
          "bleed-track mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-2 [@media(pointer:fine)]:cursor-grab",
          "data-[dragging=true]:cursor-grabbing data-[dragging=true]:snap-none data-[dragging=true]:select-none",
          trackClassName
        )}
      >
        {children}
      </ul>
    </div>
  )

  function endDrag(e: React.PointerEvent<HTMLUListElement>) {
    const d = drag.current
    drag.current = null
    const el = trackRef.current
    if (!d || !el) return
    if (d.moved) {
      delete el.dataset.dragging
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId)
      suppressClick.current = true
      setTimeout(() => (suppressClick.current = false), 0)
    }
  }
}
