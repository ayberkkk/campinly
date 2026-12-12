"use client"

import { useEffect, useRef } from "react"

import { formatCount } from "@/lib/ui/campsite-format"

const DURATION_MS = 1100

/**
 * Görününce bir kez sayarak gelen sayı (Vengeance UI "Stats Counter" deseni, kütüphanesiz).
 * Sunucu gerçek değeri yazar: JS yoksa, hareket azaltılmışsa ya da sayı zaten ekrandaysa hiç oynamaz.
 * Ekran okuyucu her zaman gerçek değeri okur.
 */
export function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    if (el.getBoundingClientRect().top < window.innerHeight) return
    el.textContent = "0"
    let frame = 0
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return
        io.disconnect()
        const start = performance.now()
        const tick = (now: number) => {
          const t = Math.min(1, Math.max(0, (now - start) / DURATION_MS))
          el.textContent = formatCount(Math.round(value * (1 - (1 - t) ** 4)))
          if (t < 1) frame = requestAnimationFrame(tick)
        }
        frame = requestAnimationFrame(tick)
      },
      { threshold: 0.4 }
    )
    io.observe(el)
    return () => {
      io.disconnect()
      cancelAnimationFrame(frame)
      el.textContent = formatCount(value)
    }
  }, [value])

  return (
    <>
      <span ref={ref} aria-hidden="true">
        {formatCount(value)}
      </span>
      <span className="sr-only">{formatCount(value)}</span>
    </>
  )
}
