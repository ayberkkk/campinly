"use client"

import { useLayoutEffect, useRef } from "react"

type Kind = "rise" | "slide" | "fade" | "stagger" | "stage"

/**
 * Kaydırınca beliren bölüm (yalnızca açılış sayfası). Bir kez çalışır.
 * - Sunucu çıktısı ve JS'siz görünüm tam görünür (`idle`); hareket tercihi "azalt" ise hiç gizlenmez.
 * - Zaten ekrandaysa animasyonsuz kalır (`seen`); aşağıdaysa saklanıp (`armed`) görününce (`in`) belirir.
 * - Hareket yalnızca opacity + transform; ayrıntı app/globals.css ("Kaydırınca beliren bölümler").
 * Türler: rise (yukarı), slide (sağdan), fade (yalnız opaklık), stagger (çocuklar `.rv` + `--i` ile sırayla),
 * stage (içerideki harita koreografisini başlatır).
 */
export function Reveal({
  as: Tag = "div",
  kind = "rise",
  className,
  children,
  ...rest
}: { as?: "div" | "section" | "aside"; kind?: Kind } & Omit<React.HTMLAttributes<HTMLElement>, "className" | "children"> & { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    // Activity yeniden gösterimi (cacheComponents, sayfaya geri dönüş): bir kez oynamış bölüm yeniden saklanmaz
    if (el.dataset.reveal === "in" || el.dataset.reveal === "seen") return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
      el.dataset.reveal = "seen"
      return
    }
    const r = el.getBoundingClientRect()
    if (r.bottom <= 0 || r.top < window.innerHeight * 0.9) {
      // Zaten görünür ya da kaydırma konumunun üstünde: sahnelemeye gerek yok
      el.dataset.reveal = "seen"
      return
    }
    el.dataset.reveal = "armed"
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.dataset.reveal = "in"
          io.disconnect()
        }
      },
      { threshold: 0.1, rootMargin: "0px 0px -8% 0px" }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const Comp = Tag as React.ElementType
  return (
    <Comp ref={ref} data-reveal="idle" data-kind={kind} className={className} {...rest}>
      {children}
    </Comp>
  )
}
