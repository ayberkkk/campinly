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
  // Bir kez saydıysa (ya da sayım yarıda kaldıysa) sayfaya dönüşte (Activity yeniden gösterimi) baştan saymaz
  const done = useRef(false)

  useEffect(() => {
    const el = ref.current
    if (!el || done.current || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    if (el.getBoundingClientRect().top < window.innerHeight) return
    el.textContent = "0"
    let frame = 0
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return
        io.disconnect()
        done.current = true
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
      {/* Görünmez son değer genişliği tutar: sayarken sütun genişleyip yanındakileri kaydırmaz */}
      <span aria-hidden="true" className="inline-grid">
        <span className="invisible col-start-1 row-start-1">{formatCount(value)}</span>
        <span ref={ref} className="col-start-1 row-start-1">
          {formatCount(value)}
        </span>
      </span>
      <span className="sr-only">{formatCount(value)}</span>
    </>
  )
}
