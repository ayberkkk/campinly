import Link from "next/link"
import { ArrowRight } from "lucide-react"

import type { LandingData } from "@/components/landing/data"
import { provincePhoto } from "@/components/landing/province-photos"
import { ProvinceShowcase } from "@/components/landing/province-showcase"
import { Reveal } from "@/components/landing/reveal"
import type { LandingContent } from "@/content/landing"

/** İle göre göz at: en çok kampı olan iller, hepsi görselli. */
export function ProvincesSection({ c, data }: { c: LandingContent["provinces"]; data: LandingData }) {
  if (data.topProvinces.length === 0) return null
  return (
    <Reveal as="section" kind="stagger" aria-labelledby="iller-baslik" className="px-safe mx-auto w-full max-w-6xl py-12 md:py-20">
      <div className="flex flex-col items-start gap-x-8 gap-y-2 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 id="iller-baslik" className="text-title font-semibold">
            {c.heading}
          </h2>
          <p className="mt-1.5 max-w-[56ch] text-pretty text-muted-foreground">{c.lead}</p>
        </div>
        <Link href={c.allLink.href} className="inline-flex h-11 shrink-0 items-center gap-1.5 font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">
          {c.allLink.label}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <ProvinceShowcase items={data.topProvinces.map((p) => ({ ...p, src: provincePhoto(p.slug) }))} countSuffix={c.countSuffix} />
    </Reveal>
  )
}

export function ProvincesSkeleton() {
  return (
    <div aria-hidden="true" className="px-safe mx-auto w-full max-w-6xl py-12 md:py-20">
      <div className="h-9 w-64 rounded bg-secondary" />
      <div className="mt-3 h-5 w-96 max-w-full rounded bg-secondary" />
      <div className="mt-6 grid gap-5 lg:grid-cols-[1.15fr_1fr] lg:gap-8">
        <div className="h-64 rounded-3xl bg-secondary sm:h-80 lg:h-[35rem]" />
        <div className="h-[35rem] rounded-3xl bg-secondary/60" />
      </div>
    </div>
  )
}
