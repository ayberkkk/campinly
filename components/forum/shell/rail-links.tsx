"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState, type ReactNode } from "react"

import { cn } from "@/lib/utils"

export type RailItem = { href: string; label: string; count: number; tile: ReactNode }

/**
 * Kategori kanalları. Masaüstünde tek vurgu zemini satırlar arasında kayar ve fare çıkınca etkin satıra döner
 * (Animate UI "Highlight" deseni, kütüphanesiz). Satır yüksekliği sabit (2.75rem + 0.25rem) olduğu için ölçüm gerekmez.
 */
export function RailLinksView({ items, pathname }: { items: RailItem[]; pathname: string | null }) {
  const [hover, setHover] = useState<number | null>(null)
  const active = items.findIndex((it) => pathname !== null && (pathname === it.href || (it.href !== "/forum" && pathname.startsWith(`${it.href}/`))))
  const target = hover ?? active
  const listRef = useRef<HTMLUListElement>(null)
  // Dar ekrandaki yatay şeritte etkin kategori görünür başlasın (yalnızca şerit kayar, sayfa değil)
  useEffect(() => {
    const list = listRef.current
    const link = list?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!list || !link || list.scrollWidth <= list.clientWidth) return
    const l = list.getBoundingClientRect()
    const a = link.getBoundingClientRect()
    list.scrollLeft += a.left - l.left - (l.width - a.width) / 2
  }, [active])
  return (
    <ul
      ref={listRef}
      onPointerLeave={() => setHover(null)}
      className="relative flex gap-2 overflow-x-auto px-(--rail-bleed) pb-1 [scrollbar-width:none] lg:flex-col lg:gap-1 lg:overflow-visible lg:px-0 lg:pb-0"
    >
      <li
        aria-hidden="true"
        role="presentation"
        style={{ translate: `0 ${Math.max(target, 0) * 3}rem` }}
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 hidden h-11 rounded-xl bg-card transition-[translate,opacity] duration-200 ease-out-strong motion-reduce:transition-[opacity] lg:block",
          target < 0 && "opacity-0"
        )}
      />
      {items.map((it, i) => (
        <li key={it.href} className="relative shrink-0" onPointerEnter={(e) => e.pointerType === "mouse" && setHover(i)}>
          <Link
            href={it.href}
            aria-current={i === active ? "page" : undefined}
            className={cn(
              "flex h-11 items-center gap-2.5 rounded-xl bg-card pr-3.5 pl-2 text-[0.9375rem] font-medium whitespace-nowrap outline-none transition-[background-color,color,scale] duration-150 ease-out-strong active:scale-[0.98] focus-visible:ring-3 focus-visible:ring-ring/50 lg:bg-transparent",
              i === active && "bg-[var(--forum-ink)] font-semibold text-white lg:bg-transparent lg:text-foreground"
            )}
          >
            {it.tile}
            <span className="lg:flex-1">{it.label}</span>
            <span className={cn("text-sm font-normal tabular-nums", i === active ? "opacity-80" : "text-muted-foreground")}>
              {it.count}
              <span className="sr-only"> konu</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function RailLinks({ items }: { items: RailItem[] }) {
  return <RailLinksView items={items} pathname={usePathname()} />
}
