import Link from "next/link"
import { ArrowRight } from "lucide-react"

import { ContourLines } from "@/components/brand/contour"
import type { LandingData } from "@/components/landing/data"
import { HeroMap } from "@/components/landing/hero-map"
import { Reveal } from "@/components/landing/reveal"
import { Figures } from "@/components/landing/sections"
import { Skeleton } from "@/components/ui/skeleton"
import type { LandingContent } from "@/content/landing"

function Head({ c }: { c: LandingContent["mapSection"] }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div>
        <h2 id="harita-baslik" className="text-title font-semibold">
          {c.heading}
        </h2>
        <p className="mt-1.5 max-w-[56ch] text-pretty text-muted-foreground">{c.lead}</p>
      </div>
      <Link href={c.link.href} className="inline-flex h-11 items-center gap-1.5 font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">
        {c.link.label}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </div>
  )
}

/**
 * Markanın imzası: gerçek kamp noktalarından çizilen Türkiye. Nokta şeridi bölüm ekrana girince sahnelenir
 * (Reveal kind="stage"); altında canlı sayılar. Sunucuda üretilir.
 */
export function MapSection({ c, hero, figures, data }: { c: LandingContent["mapSection"]; hero: LandingContent["hero"]; figures: LandingContent["figures"]; data: LandingData }) {
  return (
    <Reveal as="section" kind="stage" aria-labelledby="harita-baslik" className="border-y bg-secondary/70">
      <div className="px-safe mx-auto flex max-w-6xl flex-col gap-8 py-12 md:py-20">
        <Head c={c} />
        <HeroMap data={data} ariaLabel={hero.mapAriaLabel} caption={hero.mapCaption} />
        <Figures c={figures} data={data} />
      </div>
    </Reveal>
  )
}

/** Aynı en-boy oranı ve plaka yükseklikleri: gerçek içerik gelince kayma yok. */
export function MapSectionSkeleton({ c }: { c: LandingContent["mapSection"] }) {
  return (
    <section aria-labelledby="harita-baslik" className="border-y bg-secondary/70">
      <div className="px-safe mx-auto flex max-w-6xl flex-col gap-8 py-12 md:py-20">
        <Head c={c} />
        <div aria-hidden="true" className="flex flex-col gap-6">
          <div className="relative isolate aspect-[1000/430] w-full overflow-hidden rounded-lg">
            <ContourLines animate={false} className="absolute inset-0 -z-10 size-full opacity-70" />
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-[6.25rem] rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
