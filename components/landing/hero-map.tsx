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

/**
 * Açılış kahraman haritası: MapLibre yok. Gerçek kamp noktaları tek SVG'de çizilir, nokta şekli Türkiye'nin
 * kendisini ortaya çıkarır. Sunucuda üretilir, JS gerektirmez; hareket yalnızca CSS (tercihe saygılı).
 */
export function HeroMap({ data, ariaLabel, caption, className }: { data: LandingData; ariaLabel: string; caption: string; className?: string }) {
  return (
    <figure className={className}>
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
        {data.featured.map((f, i) => (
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
            <span className="hidden max-w-[11rem] -translate-y-0.5 rounded-md border bg-card px-2 py-1 text-left text-[0.75rem] leading-tight shadow-sm sm:block">
              <span className="block truncate font-semibold">{f.title}</span>
              <span className="block truncate text-muted-foreground">{f.place}</span>
            </span>
            <Plaque kind={f.kind} fee={f.fee} />
          </Link>
        ))}
      </div>
      <figcaption className="mt-2 font-mono text-[0.75rem] text-muted-foreground">{caption}</figcaption>
    </figure>
  )
}
