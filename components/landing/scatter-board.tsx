"use client"

import { useRef } from "react"

/** Bırakınca kartın kendi hızıyla kaç ms daha yol alacağı */
const GLIDE_MS = 140

type Drag = { el: HTMLElement; id: number; x: number; y: number; ox: number; oy: number; minX: number; maxX: number; minY: number; maxY: number; moved: boolean; vx: number; vy: number; lx: number; ly: number; lt: number }

/** Sınırın dışına çıkıldıkça direnç (duvara çarpmaz, yavaşlar) */
const band = (v: number, min: number, max: number) => (v < min ? min + (v - min) * 0.2 : v > max ? max + (v - max) * 0.2 : v)
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/**
 * Masaya saçılmış kartlar: fareyle tutulup sürüklenir, bırakınca hızıyla kayar. Çocuklar `<li>` olmalıdır.
 * Dokunmatikte sürükleme yoktur (sayfa kaydırmasıyla çakışır); kartlar bağlantı olarak çalışır.
 * Konum doğrudan `translate` özelliğine yazılır, React durumu kullanılmaz.
 */
export function ScatterBoard({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  const boardRef = useRef<HTMLUListElement>(null)
  const drag = useRef<Drag | null>(null)
  const top = useRef(10)
  const suppressClick = useRef(false)

  const end = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (!d.moved) return
    delete d.el.dataset.dragging
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const still = reduced || performance.now() - d.lt > 80
    const x = clamp(d.ox + e.clientX - d.x + (still ? 0 : d.vx * GLIDE_MS), d.minX, d.maxX)
    const y = clamp(d.oy + e.clientY - d.y + (still ? 0 : d.vy * GLIDE_MS), d.minY, d.maxY)
    d.el.style.transition = reduced ? "none" : "translate 450ms var(--ease-out-strong)"
    d.el.style.translate = `${x}px ${y}px`
    suppressClick.current = true
    setTimeout(() => (suppressClick.current = false), 0)
  }

  return (
    <ul
      ref={boardRef}
      aria-label={label}
      className={className}
      onDragStart={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.pointerType !== "mouse" || e.button !== 0 || drag.current) return
        const el = (e.target as HTMLElement).closest<HTMLElement>("li[data-card]")
        const board = boardRef.current
        if (!el || !board) return
        // Kayarken yakalanırsa o anki konumundan devam eder
        const [ox = 0, oy = 0] = getComputedStyle(el).translate.split(" ").map((v) => parseFloat(v) || 0)
        const r = el.getBoundingClientRect()
        const b = board.getBoundingClientRect()
        drag.current = {
          el, id: e.pointerId, x: e.clientX, y: e.clientY, ox, oy,
          minX: ox + b.left - r.left, maxX: ox + b.right - r.right, minY: oy + b.top - r.top, maxY: oy + b.bottom - r.bottom,
          moved: false, vx: 0, vy: 0, lx: e.clientX, ly: e.clientY, lt: performance.now(),
        }
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d || d.id !== e.pointerId) return
        const dx = e.clientX - d.x
        const dy = e.clientY - d.y
        if (!d.moved) {
          if (Math.hypot(dx, dy) < 6) return
          d.moved = true
          d.el.setPointerCapture(e.pointerId)
          d.el.dataset.dragging = "true"
          d.el.style.transition = "none"
          d.el.style.zIndex = String(++top.current)
        }
        const now = performance.now()
        const dt = Math.max(1, now - d.lt)
        d.vx = (e.clientX - d.lx) / dt
        d.vy = (e.clientY - d.ly) / dt
        d.lx = e.clientX
        d.ly = e.clientY
        d.lt = now
        d.el.style.translate = `${band(d.ox + dx, d.minX, d.maxX)}px ${band(d.oy + dy, d.minY, d.maxY)}px`
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onClickCapture={(e) => {
        if (!suppressClick.current) return
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      {children}
    </ul>
  )
}
