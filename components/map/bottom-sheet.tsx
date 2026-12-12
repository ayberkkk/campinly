"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"

import { cn } from "@/lib/utils"

export type Snap = "peek" | "half" | "full"

type Props = {
  snap: Snap
  onSnapChange: (s: Snap) => void
  label: string
  /** Sürüklenebilir başlık bölgesi (tutamaç altı): sayı, sıralama vb. */
  header: React.ReactNode
  /** Kaydırılabilir içerik */
  children: React.ReactNode
  /** Sayfanın üst kenarının üstünde yüzen alan (seçili kart, atıf). Sayfayla birlikte hareket eder. */
  topSlot?: React.ReactNode
  /** px: görünür "peek" yüksekliği */
  peekHeight?: number
  /** px: tam açıkken üstte bırakılan boşluk (arama çubuğu) */
  topGap?: number
  className?: string
}

const SPRING = { stiffness: 420, damping: 36 } // ~0.88 sönüm oranı: hafif, neredeyse görünmez aşım
/** Bu genişlikten itibaren liste sabit yan panel; altında alt sayfa (768px tablette harita tam genişlikte kalır). */
const MD = "(min-width: 64rem)"

/**
 * Üç duraklı alt sayfa (peek / half / full). Gesture kuralları:
 *  - Parmak aşağıdayken konum 1:1 (doğrudan transform yazımı, React durumu yok, geçiş yok).
 *  - Bırakınca hıza tohumlanmış yay; mesafe VEYA hız ile durak seçilir.
 *  - Her an yakalanabilir (animasyon iptal edilip mevcut konumdan sürüş devam eder).
 *  - Sınır ötesinde lastik etkisi. Kaydırma çakışması: yalnızca "full" durumunda içerik kayar;
 *    en üstteyken aşağı çekmek sayfayı devralır.
 */
export function BottomSheet({
  snap,
  onSnapChange,
  label,
  header,
  children,
  topSlot,
  peekHeight = 84,
  topGap = 76,
  className,
}: Props) {
  const rootRef = useRef<HTMLElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const [mobile, setMobile] = useState(false)

  const y = useRef(0)
  const raf = useRef(0)
  const snapNow = useRef<Snap>(snap)
  const stops = useRef({ full: 0, half: 0, peek: 0 })
  const drag = useRef<{ startY: number; startSheetY: number; id: number; last: { t: number; y: number }[] } | null>(null)
  const pending = useRef<{ startY: number; id: number; x: number; t: number } | null>(null)
  const cb = useRef({ onSnapChange })
  useEffect(() => {
    cb.current = { onSnapChange }
  })

  useEffect(() => {
    const mq = window.matchMedia(MD)
    const u = () => setMobile(!mq.matches)
    u()
    mq.addEventListener("change", u)
    return () => mq.removeEventListener("change", u)
  }, [])

  const write = useCallback((v: number) => {
    y.current = v
    const el = rootRef.current
    if (el) el.style.transform = `translate3d(0, ${v}px, 0)`
  }, [])

  const measure = useCallback(() => {
    const el = rootRef.current
    const parent = el?.parentElement
    if (!el || !parent) return
    const H = el.offsetHeight
    const parentH = parent.clientHeight
    stops.current = {
      full: 0,
      half: Math.max(0, H - Math.round(Math.min(parentH * 0.5, H - 120))),
      peek: Math.max(0, H - peekHeight),
    }
  }, [peekHeight])

  const springTo = useCallback(
    (target: number, v0 = 0) => {
      cancelAnimationFrame(raf.current)
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        write(target)
        return
      }
      let v = v0
      let last = performance.now()
      const step = (now: number) => {
        const dt = Math.min(0.032, (now - last) / 1000)
        last = now
        const a = -SPRING.stiffness * (y.current - target) - SPRING.damping * v
        v += a * dt
        write(y.current + v * dt)
        if (Math.abs(y.current - target) < 0.3 && Math.abs(v) < 6) {
          write(target)
          return
        }
        raf.current = requestAnimationFrame(step)
      }
      raf.current = requestAnimationFrame(step)
    },
    [write]
  )

  // Ölçü + duruma göre konum (boyut değişince zıplamadan)
  useLayoutEffect(() => {
    const el = rootRef.current
    if (!el) return
    const apply = () => {
      measure()
      if (!window.matchMedia(MD).matches) write(stops.current[snapNow.current])
    }
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(el)
    if (el.parentElement) ro.observe(el.parentElement)
    return () => {
      ro.disconnect()
      cancelAnimationFrame(raf.current)
    }
  }, [measure, write])

  // Dışarıdan gelen durak değişimi
  useEffect(() => {
    if (snap === snapNow.current && !drag.current) return
    snapNow.current = snap
    if (!window.matchMedia(MD).matches && !drag.current) springTo(stops.current[snap])
  }, [snap, springTo])

  const release = useCallback(
    (velocity: number) => {
      const s = stops.current
      const order: Snap[] = ["full", "half", "peek"]
      const ys = order.map((k) => s[k])
      const projected = y.current + velocity * 0.16
      let idx = 0
      let best = Infinity
      ys.forEach((v, i) => {
        const d = Math.abs(v - projected)
        if (d < best) {
          best = d
          idx = i
        }
      })
      // Hızlı fırlatma: bir sonraki durağa (yönde) atla
      const cur = order.indexOf(snapNow.current)
      if (Math.abs(velocity) > 900) idx = Math.min(2, Math.max(0, cur + (velocity > 0 ? 1 : -1)))
      const next = order[idx]
      snapNow.current = next
      cb.current.onSnapChange(next)
      springTo(s[next], velocity)
    },
    [springTo]
  )

  const begin = useCallback((clientY: number, id: number) => {
    cancelAnimationFrame(raf.current)
    drag.current = { startY: clientY, startSheetY: y.current, id, last: [{ t: performance.now(), y: clientY }] }
  }, [])

  const move = useCallback(
    (clientY: number) => {
      const d = drag.current
      if (!d) return
      const raw = d.startSheetY + (clientY - d.startY)
      const { full, peek } = stops.current
      let v = raw
      if (raw < full) v = full + (raw - full) * 0.22
      else if (raw > peek) v = peek + (raw - peek) * 0.22
      write(v)
      const now = performance.now()
      d.last.push({ t: now, y: clientY })
      while (d.last.length > 2 && now - d.last[0].t > 90) d.last.shift()
    },
    [write]
  )

  const end = useCallback(() => {
    const d = drag.current
    if (!d) return
    drag.current = null
    const a = d.last[0]
    const b = d.last[d.last.length - 1]
    const dt = Math.max(16, b.t - a.t)
    release(((b.y - a.y) / dt) * 1000)
  }, [release])

  // Gösterge/başlık + (full dışında) içerikten sürükleme: işaretçi olayları
  const onPointerDown = (e: React.PointerEvent) => {
    if (window.matchMedia(MD).matches || e.button !== 0) return
    if (snapNow.current === "full" && contentRef.current?.contains(e.target as Node)) return
    // İkinci parmak: sürükleme başladıktan sonra sayfa ilk parmağa bağlı kalır (zıplama yok)
    // Yutulmuş bir pointerup bekleyen durumu kilitli bırakmasın: 1 sn'den eski kayıt yok sayılır
    if (drag.current || (pending.current && pending.current.id !== e.pointerId && e.timeStamp - pending.current.t < 1000)) return
    pending.current = { startY: e.clientY, id: e.pointerId, x: e.clientX, t: e.timeStamp }
    cancelAnimationFrame(raf.current) // yay hâlindeyken yakala: mevcut konumdan devam
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const p = pending.current
    if (drag.current && drag.current.id === e.pointerId) {
      move(e.clientY)
      return
    }
    if (!p || p.id !== e.pointerId) return
    const dy = e.clientY - p.startY
    const dx = e.clientX - p.x
    if (Math.abs(dy) > 6 && Math.abs(dy) > Math.abs(dx)) {
      begin(p.startY, e.pointerId)
      try {
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      } catch {}
      move(e.clientY)
    }
  }
  const onPointerUp = (e: React.PointerEvent) => {
    if (pending.current?.id === e.pointerId) pending.current = null
    if (drag.current?.id === e.pointerId) {
      try {
        ;(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId)
      } catch {}
      end()
    }
  }

  // "full" iken içerik kaydırıcısı: en üstteyken aşağı çekme sayfayı devralır (dokunmatik)
  useEffect(() => {
    const sc = contentRef.current
    if (!sc) return
    let y0 = 0
    let handoff = false
    const onStart = (e: TouchEvent) => {
      handoff = false
      y0 = e.touches[0].clientY
    }
    const onMove = (e: TouchEvent) => {
      if (window.matchMedia(MD).matches || snapNow.current !== "full") return
      const cy = e.touches[0].clientY
      if (!handoff) {
        if (sc.scrollTop <= 0 && cy - y0 > 4) {
          handoff = true
          begin(cy, -1)
        } else return
      }
      if (e.cancelable) e.preventDefault()
      move(cy)
    }
    const onEnd = () => {
      if (handoff) {
        handoff = false
        end()
      }
    }
    sc.addEventListener("touchstart", onStart, { passive: true })
    sc.addEventListener("touchmove", onMove, { passive: false })
    sc.addEventListener("touchend", onEnd)
    sc.addEventListener("touchcancel", onEnd)
    return () => {
      sc.removeEventListener("touchstart", onStart)
      sc.removeEventListener("touchmove", onMove)
      sc.removeEventListener("touchend", onEnd)
      sc.removeEventListener("touchcancel", onEnd)
    }
  }, [begin, move, end])

  const cycle = () => {
    const next: Snap = snapNow.current === "peek" ? "half" : snapNow.current === "half" ? "full" : "peek"
    snapNow.current = next
    onSnapChange(next)
    springTo(stops.current[next])
  }

  return (
    <section
      ref={rootRef}
      aria-label={label}
      data-snap={snap}
      style={{ ["--sheet-gap" as string]: `${topGap}px` }}
      className={cn(
        // mobil: haritanın üstünde, alta yapışık sayfa. masaüstü: sabit sol panel.
        "max-lg:absolute max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-20 max-lg:h-[calc(100%-var(--sheet-gap))] max-lg:will-change-transform max-lg:rounded-t-2xl max-lg:shadow-[0_-8px_28px_-10px_oklch(0.2_0.03_160/0.35)]",
        "flex min-h-0 flex-col bg-background lg:relative lg:h-full lg:transform-none! lg:border-r",
        className
      )}
    >
      {topSlot ? <div className="pointer-events-none absolute inset-x-0 bottom-full z-10 lg:hidden">{topSlot}</div> : null}

      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="shrink-0 touch-none max-lg:cursor-grab lg:touch-auto"
      >
        <button
          type="button"
          onClick={cycle}
          aria-expanded={snap !== "peek"}
          aria-label={snap === "full" ? "Listeyi küçült" : "Listeyi büyüt"}
          className="group/handle mx-auto flex h-7 w-full items-center justify-center outline-none focus-visible:bg-accent lg:hidden"
        >
          <span aria-hidden="true" className="h-1.5 w-11 rounded-full bg-input/70 transition-[width,background-color] duration-150 group-active/handle:w-14 group-active/handle:bg-input" />
        </button>
        {header}
      </div>

      <div
        ref={contentRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        inert={mobile && snap === "peek"}
        className={cn(
          "min-h-0 flex-1 overscroll-contain",
          // yalnızca full'de (ve masaüstünde) kayar; aksi hâlde dikey hareket sayfaya gider
          snap === "full" ? "overflow-y-auto touch-pan-y" : "max-lg:touch-pan-x max-lg:overflow-hidden lg:overflow-y-auto"
        )}
      >
        {children}
      </div>
    </section>
  )
}
