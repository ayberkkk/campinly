"use client"

import { useEffect, useRef, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { ArrowRight } from "lucide-react"

import { formatCount } from "@/lib/ui/campsite-format"
import { cn } from "@/lib/utils"

export type ShowcaseProvince = { slug: string; name: string; count: number; src: string }

/**
 * Büyük görsel sahnesi + küçük görselli il listesi. Fareyle üstüne gelinen ya da odaklanan il sahneye çıkar.
 * Dokunmatikte sahne ilk ilde kalır; her satırın kendi görseli olduğu için bilgi kaybı olmaz.
 * Vurgu zemini satırlar arasında kayar (Animate UI "Highlight" deseni). Sahne görselleri, fare listeye ilk girdiğinde yüklenir.
 */
export function ProvinceShowcase({ items, countSuffix }: { items: ShowcaseProvince[]; countSuffix: string }) {
  const [active, setActive] = useState(0)
  const [primed, setPrimed] = useState(false)
  const current = items[active]
  const listRef = useRef<HTMLUListElement>(null)
  const glowRef = useRef<HTMLLIElement>(null)

  // Zemin etkin satırın ölçüsünü alır; yalnızca `translate` geçişlidir. Pencere değişince yeniden ölçülür.
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const place = () => {
      const row = list.querySelectorAll<HTMLElement>("li[data-row]")[active]
      const glow = glowRef.current
      if (!row || !glow) return
      glow.style.width = `${row.offsetWidth}px`
      glow.style.height = `${row.offsetHeight}px`
      glow.style.translate = `${row.offsetLeft}px ${row.offsetTop}px`
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(list)
    return () => ro.disconnect()
  }, [active])

  return (
    <div className="mt-6 grid gap-5 lg:grid-cols-[1.15fr_1fr] lg:gap-8">
      {/* Listedeki bağlantının fare için büyük kopyası: klavye ve ekran okuyucuda tekrar etmez */}
      <Link
        href={`/kamp-alanlari/${current.slug}`}
        tabIndex={-1}
        aria-hidden="true"
        style={{ "--i": 0 } as React.CSSProperties}
        className="rv relative isolate flex h-64 flex-col justify-end overflow-hidden rounded-3xl bg-primary p-5 text-white transition-[scale] duration-150 ease-out-strong active:scale-[0.99] sm:h-80 md:p-8 lg:h-auto lg:min-h-[35rem]"
      >
        {items.map((p, i) =>
          i === active || i === 0 || primed ? (
            <Image
              key={p.slug}
              src={p.src}
              alt=""
              fill
              sizes="(min-width: 1024px) 600px, 100vw"
              className={cn(
                "object-cover",
                // Gelen görsel üstte belirir; giden, geçiş bitene kadar altta dolu kalır (arada zemin görünmez)
                i === active
                  ? "-z-10 scale-100 opacity-100 transition-[opacity,scale] duration-250 ease-out-strong motion-reduce:transition-opacity"
                  : "-z-20 scale-[1.04] opacity-0 transition-[opacity,scale] delay-250 duration-0"
              )}
            />
          ) : null
        )}
        <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
        <span className="font-display text-4xl leading-none font-bold text-balance md:text-6xl">{current.name}</span>
        <span className="mt-3 flex items-center justify-between gap-3 text-base font-medium md:text-lg">
          <span className="tabular-nums">
            {formatCount(current.count)} {countSuffix}
          </span>
          <span className="flex size-12 items-center justify-center rounded-full bg-ember text-ember-foreground">
            <ArrowRight className="size-5" />
          </span>
        </span>
      </Link>

      <ul ref={listRef} className="rv relative grid grid-cols-2 content-between gap-x-2 gap-y-1" style={{ "--i": 1 } as React.CSSProperties} onPointerEnter={(e) => e.pointerType === "mouse" && setPrimed(true)}>
        <li ref={glowRef} aria-hidden="true" role="presentation" className="pointer-events-none absolute top-0 left-0 hidden rounded-2xl bg-accent transition-[translate] duration-200 ease-out-strong motion-reduce:transition-none lg:block" />
        {items.map((p, i) => (
          <li key={p.slug} data-row="" className="relative min-w-0">
            <Link
              href={`/kamp-alanlari/${p.slug}`}
              onPointerEnter={(e) => e.pointerType === "mouse" && setActive(i)}
              onFocus={() => setActive(i)}
              className="flex items-center gap-3 rounded-2xl p-1.5 outline-none transition-[scale] duration-150 ease-out-strong focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98]"
            >
              <span className="relative size-12 shrink-0 overflow-hidden rounded-xl bg-secondary">
                <Image src={p.src} alt="" fill sizes="48px" className="object-cover" />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-display text-[1.0625rem] leading-tight font-semibold">{p.name}</span>
                <span className="block text-sm text-muted-foreground tabular-nums">
                  {formatCount(p.count)} {countSuffix}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
