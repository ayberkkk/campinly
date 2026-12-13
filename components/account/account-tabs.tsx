"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { Bookmark, KeyRound, ShieldCheck, Tent, UserRound } from "lucide-react"

import { cn } from "@/lib/utils"

export type AccountTabKey = "profile" | "favorite" | "stayed" | "security" | "privacy"

const TABS = [
  { key: "profile", href: "/hesap", label: "Genel", Icon: UserRound },
  { key: "favorite", href: "/hesap/favoriler", label: "Favorilerim", Icon: Bookmark },
  { key: "stayed", href: "/hesap/kamp-yaptiklarim", label: "Kamp yaptıklarım", Icon: Tent },
  { key: "security", href: "/hesap/guvenlik", label: "Güvenlik", Icon: KeyRound },
  { key: "privacy", href: "/hesap/gizlilik", label: "Gizlilik", Icon: ShieldCheck },
] as const

// Kenar soluklaşması: yalnızca o yönde kaydırılacak içerik varken görünür
const FADE_BOTH = "[mask-image:linear-gradient(to_right,transparent,#000_2rem,#000_calc(100%-2rem),transparent)]"
const FADE_END = "[mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)]"
const FADE_START = "[mask-image:linear-gradient(to_right,transparent,#000_2rem)]"

/** Hesap menüsü. Geniş ekranda solda, kaydırınca yerinde kalan dikey liste; dar ekranda yatay kayan haplar (kenar soluklaşması ipucu verir). */
export function AccountTabs({ current }: { current: AccountTabKey }) {
  const activeRef = useRef<HTMLAnchorElement>(null)
  const boxRef = useRef<HTMLElement>(null)
  const [edges, setEdges] = useState({ start: false, end: false })

  const measure = useCallback(() => {
    const box = boxRef.current
    if (!box) return
    const start = box.scrollLeft > 4
    const end = box.scrollLeft + box.clientWidth < box.scrollWidth - 4
    setEdges((e) => (e.start === start && e.end === end ? e : { start, end }))
  }, [])

  // Etkin sekme görünür alanın dışında kalmasın (ör. Gizlilik)
  useEffect(() => {
    const el = activeRef.current
    const box = el?.parentElement
    if (!el || !box) return
    box.scrollLeft = Math.max(0, el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2)
    measure()
  }, [current, measure])

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const ro = new ResizeObserver(measure)
    ro.observe(box)
    return () => ro.disconnect()
  }, [measure])

  return (
    <nav
      ref={boxRef}
      onScroll={measure}
      aria-label="Hesap bölümleri"
      className={cn(
        "relative -mx-4 flex touch-pan-x gap-1.5 overflow-x-auto overflow-y-hidden px-4 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:sticky lg:top-24 lg:mx-0 lg:flex-col lg:self-start lg:overflow-visible lg:p-0 lg:[mask-image:none]",
        edges.start && edges.end ? FADE_BOTH : edges.end ? FADE_END : edges.start ? FADE_START : "",
      )}
    >
      {TABS.map((t) => {
        const active = t.key === current
        return (
          <Link
            key={t.key}
            ref={active ? activeRef : undefined}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-full px-4 text-[0.9375rem] font-semibold whitespace-nowrap outline-none transition-colors duration-150 focus-visible:ring-3 focus-visible:ring-ring/50",
              active ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground/85 hover:bg-accent lg:bg-transparent lg:hover:bg-secondary",
            )}
          >
            <t.Icon aria-hidden="true" className="size-[1.125rem] shrink-0" />
            {t.label}
          </Link>
        )
      })}
    </nav>
  )
}
