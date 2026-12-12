import Link from "next/link"

import { ContourLines } from "@/components/brand/contour"
import type { LandingData } from "@/components/landing/data"
import { ICON_PATHS } from "@/lib/ui/icon-paths"
import { cn } from "@/lib/utils"

const PEAKS = [
  { cx: 250, cy: 210, rings: 10, r0: 14, step: 15, seed: 1.1 },
  { cx: 120, cy: 120, rings: 6, r0: 10, step: 14, seed: 3.3 },
  { cx: 330, cy: 280, rings: 8, r0: 12, step: 13, seed: 0.4 },
]

function Plaque({ kind, fee }: { kind: "CAMP_SITE" | "CARAVAN_SITE"; fee: "FREE" | "PAID" | "UNKNOWN" }) {
  const body = fee === "FREE" ? "var(--ember)" : fee === "PAID" ? "var(--primary)" : "var(--card)"
  const glyph = fee === "FREE" ? "var(--ember-foreground)" : fee === "PAID" ? "var(--primary-foreground)" : "var(--primary)"
  const path = "M7 7h18v14l-9 10-9-10z"
  return (
    <svg viewBox="0 0 32 38" aria-hidden="true" focusable="false" className="h-9 w-8 drop-shadow-[0_2px_3px_oklch(0.2_0.03_160/0.35)]">
      <path d={path} fill="var(--background)" stroke="var(--background)" strokeWidth="11" strokeLinejoin="round" />
      <path d={path} fill={body} stroke={fee === "UNKNOWN" ? "var(--primary)" : body} strokeWidth="7" strokeLinejoin="round" />
      <g transform="translate(7.6 4.6) scale(0.7)" fill="none" stroke={glyph} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        {ICON_PATHS[kind === "CARAVAN_SITE" ? "caravan" : "tent"].map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
    </svg>
  )
}

type Side = "top" | "high" | "right" | "left"

/**
 * Etiket çakışması: konumlar sunucuda bilindiği için etiketleri burada yerleştiririz. Kutu ölçüleri,
 * kapsayıcı en dar masaüstü genişliğinde (~520px) varsayılarak piksel cinsinden kestirilir; her pin için
 * üst, yüksek-üst, sağ, sol sırayla ilk çakışmasız yan seçilir (hiçbiri uymazsa en az çakışan).
 */
function placeLabels(items: LandingData["featured"]): Side[] {
  const W = 520
  const H = W * 0.43
  const PLAQUE_W = 32
  const PLAQUE_H = 38
  type Box = { l: number; t: number; r: number; b: number }
  const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t))
  const plaques: Box[] = items.map((f) => {
    const x = (f.x / 1000) * W
    const y = (f.y / 430) * H
    return { l: x - PLAQUE_W / 2, r: x + PLAQUE_W / 2, t: y - PLAQUE_H, b: y }
  })
  const placed: Box[] = []
  return items.map((f, i) => {
    const x = (f.x / 1000) * W
    const y = (f.y / 430) * H
    const w = Math.max(f.title.length, f.place.length) * 6.6 + 18
    const h = 36
    const mid = y - PLAQUE_H / 2
    const options: [Side, Box][] = [
      ["top", { l: x - w / 2, r: x + w / 2, t: y - PLAQUE_H - 2 - h, b: y - PLAQUE_H - 2 }],
      ["right", { l: x + PLAQUE_W / 2 + 4, r: x + PLAQUE_W / 2 + 4 + w, t: mid - h / 2, b: mid + h / 2 }],
      ["left", { l: x - PLAQUE_W / 2 - 4 - w, r: x - PLAQUE_W / 2 - 4, t: mid - h / 2, b: mid + h / 2 }],
      ["high", { l: x - w / 2, r: x + w / 2, t: y - PLAQUE_H - 52 - h, b: y - PLAQUE_H - 52 }],
    ]
    let best: { side: Side; box: Box; cost: number } | null = null
    for (const [side, box] of options) {
      const outside = Math.max(0, -box.l) + Math.max(0, box.r - W) + Math.max(0, -box.t) + Math.max(0, box.b - H)
      const cost = outside * 100 + [...placed, ...plaques.filter((_, j) => j !== i)].reduce((n, o) => n + overlap(box, o), 0)
      if (best === null || cost < best.cost) best = { side, box, cost }
      if (cost === 0) break
    }
    placed.push(best!.box)
    return best!.side
  })
}

/**
 * Açılış kahraman haritası: MapLibre yok. Gerçek kamp noktaları tek SVG'de çizilir, nokta şekli Türkiye'nin
 * kendisini ortaya çıkarır. Sunucuda üretilir, JS gerektirmez; hareket yalnızca CSS (tercihe saygılı).
 */
export function HeroMap({ data, ariaLabel, caption, className }: { data: LandingData; ariaLabel: string; caption: string; className?: string }) {
  const sides = placeLabels(data.featured)
  return (
    <figure className={className}>
      {/* Telefonda işaretler yüksek konumdaki noktalarda harita kutusunun üstüne taşar; başlığa binmesin diye üst pay */}
      <div className="pt-9 sm:pt-0">
      <div className="relative isolate aspect-[1000/430] w-full">
        <ContourLines peaks={PEAKS} className="absolute inset-0 -z-10 size-full opacity-80" />
        <svg viewBox="0 0 1000 430" role="img" aria-label={ariaLabel} className="absolute inset-0 size-full">
          {data.outline ? (
            <path d={data.outline} fill="var(--accent)" fillOpacity="0.55" stroke="var(--contour)" strokeWidth="1.1" strokeLinejoin="round" className="land-fade" />
          ) : null}
          <g fill="none" stroke="var(--primary)" strokeWidth="5.6" strokeLinecap="round" opacity="0.9">
            {data.bands.map((d, i) => (
              <path key={i} d={d} className="land-dot" style={{ "--i": i } as React.CSSProperties} />
            ))}
          </g>
          <path d={data.freePath} fill="none" stroke="var(--ember)" strokeWidth="6.4" strokeLinecap="round" className="land-free" />
        </svg>
        {data.featured.map((f, i) => {
          const side = sides[i]
          return (
            <Link
              key={f.slug}
              href={`/kamp/${f.slug}`}
              aria-label={`${f.title}, ${f.place}`}
              className={cn(
                "land-pin absolute flex -translate-x-1/2 -translate-y-full flex-col items-center outline-none focus-visible:ring-3 focus-visible:ring-ring/60 rounded-md",
                "after:absolute after:-inset-2 after:content-['']"
              )}
              style={{ left: `${f.x / 10}%`, top: `${f.y / 4.3}%`, "--i": i } as React.CSSProperties}
            >
              <span
                className={cn(
                  "absolute hidden rounded-md border bg-card px-2 py-1 text-left text-[0.75rem] leading-tight whitespace-nowrap shadow-sm sm:block",
                  side === "top" && "bottom-full left-1/2 mb-0.5 -translate-x-1/2",
                  side === "high" && "bottom-full left-1/2 mb-[3.25rem] -translate-x-1/2",
                  side === "right" && "top-1/2 left-full ml-1 -translate-y-1/2",
                  side === "left" && "top-1/2 right-full mr-1 -translate-y-1/2"
                )}
              >
                <span className="block font-semibold">{f.title}</span>
                <span className="block text-muted-foreground">{f.place}</span>
              </span>
              <Plaque kind={f.kind} fee={f.fee} />
            </Link>
          )
        })}
      </div>
      </div>
      <figcaption className="mt-2 text-[0.75rem] text-muted-foreground">
        {caption}
        {/* Telefonda etiketler gizli; işaretlerin hangi alanlar olduğu burada söylenir */}
        {data.featured.length > 0 ? (
          <span className="mt-1 block sm:hidden">
            İşaretli alanlar:{" "}
            {data.featured.map((f, i) => (
              <span key={f.slug}>
                {i > 0 ? " · " : ""}
                <Link href={`/kamp/${f.slug}`} className="inline-flex min-h-6 items-center font-medium text-foreground underline underline-offset-4">
                  {f.title}
                </Link>
                {f.place ? `, ${f.place}` : ""}
              </span>
            ))}
          </span>
        ) : null}
      </figcaption>
    </figure>
  )
}
