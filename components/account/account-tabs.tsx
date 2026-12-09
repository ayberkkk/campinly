"use client"

import Link from "next/link"
import { useEffect, useRef } from "react"

import { cn } from "@/lib/utils"

export type AccountTabKey = "profile" | "favorite" | "stayed" | "security" | "privacy"

const TABS = [
  { key: "profile", href: "/hesap", label: "Genel" },
  { key: "favorite", href: "/hesap/favoriler", label: "Favorilerim" },
  { key: "stayed", href: "/hesap/kamp-yaptiklarim", label: "Kamp yaptıklarım" },
  { key: "security", href: "/hesap/guvenlik", label: "Güvenlik" },
  { key: "privacy", href: "/hesap/gizlilik", label: "Gizlilik" },
] as const

/** Hesap sekmeleri. Dar ekranda yatay kayar; sağ kenarda solma ipucu verir (harita çipleri gibi). */
export function AccountTabs({ current }: { current: AccountTabKey }) {
  const activeRef = useRef<HTMLAnchorElement>(null)

  // Etkin sekme görünür alanın dışında kalmasın (ör. Gizlilik)
  useEffect(() => {
    const el = activeRef.current
    const box = el?.parentElement
    if (!el || !box) return
    box.scrollLeft = Math.max(0, el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2)
  }, [current])

  return (
    <nav
      aria-label="Hesap bölümleri"
      className="relative -mx-4 flex touch-pan-x gap-1 overflow-x-auto overflow-y-hidden border-b px-4 [mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)] md:mx-0 md:px-0 md:[mask-image:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
              "-mb-px inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 text-[0.9375rem] font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
              active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        )
      })}
    </nav>
  )
}
