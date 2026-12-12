import Image from "next/image"
import Link from "next/link"
import { ArrowRight } from "lucide-react"

import { Carousel } from "@/components/landing/carousel"
import { PM_VB, type LandingData, type ProvinceMap } from "@/components/landing/data"
import { PROVINCE_PHOTOS } from "@/components/landing/province-photos"
import { Reveal } from "@/components/landing/reveal"
import type { LandingContent } from "@/content/landing"
import { formatCount } from "@/lib/ui/campsite-format"
import { cn } from "@/lib/utils"

/** İlin kendi sınırı ve gerçek kamp noktaları: beyaz zemin, ladin yeşili nokta, ücretsizler sarı. */
function ProvinceDotMap({ map }: { map: ProvinceMap }) {
  return (
    <svg viewBox={`0 0 ${PM_VB.w} ${PM_VB.h}`} aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid meet" className="absolute inset-x-0 top-14 h-[calc(100%-9rem)] w-full px-3">
      <path d={map.outline} fill="var(--accent)" fillOpacity="0.7" stroke="var(--contour)" strokeWidth="1.2" strokeLinejoin="round" />
      <path d={map.dots} fill="none" stroke="var(--primary)" strokeWidth="3.4" strokeLinecap="round" opacity="0.9" />
      <path d={map.free} fill="none" stroke="var(--ember)" strokeWidth="4.2" strokeLinecap="round" />
    </svg>
  )
}

/** İl kartları: büyük dikey fotoğraf kartları, sayı rozeti, kaydırıcı. Fotoğrafı olmayan ilde nokta haritası. */
export function ProvinceCarousel({ c, carousel, data }: { c: LandingContent["provinces"]; carousel: LandingContent["carousel"]; data: LandingData }) {
  if (data.topProvinces.length === 0) return null
  // Fotoğraflı ve nokta haritalı kartlar sırayla dizilir: ilk ekranda hep fotoğraf görünür (sayıya göre sıra kendi içinde korunur)
  const withPhoto = data.topProvinces.filter((p) => PROVINCE_PHOTOS.has(p.slug))
  const withMap = data.topProvinces.filter((p) => !PROVINCE_PHOTOS.has(p.slug))
  const ordered: typeof data.topProvinces = []
  for (let i = 0; i < Math.max(withPhoto.length, withMap.length); i++) {
    if (withPhoto[i]) ordered.push(withPhoto[i])
    if (withMap[i]) ordered.push(withMap[i])
  }
  return (
    <Reveal as="section" kind="stagger" aria-labelledby="iller-baslik" className="py-12 md:py-20">
      <Carousel
        label={c.heading}
        prevLabel={carousel.prev}
        nextLabel={carousel.next}
        header={
          <div>
            <h2 id="iller-baslik" className="text-title font-semibold">
              {c.heading}
            </h2>
            <p className="mt-1.5 max-w-[56ch] text-pretty text-muted-foreground">{c.lead}</p>
            <Link href={c.allLink.href} className="mt-2 inline-flex h-11 items-center gap-1.5 font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">
              {c.allLink.label}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        }
      >
        {ordered.map((p, i) => {
          const photo = PROVINCE_PHOTOS.has(p.slug)
          return (
            <li key={p.slug} style={{ "--i": Math.min(i, 5) } as React.CSSProperties} className="rv w-[14.5rem] shrink-0 snap-start md:w-[16.5rem]">
              <Link
                href={`/kamp-alanlari/${p.slug}`}
                draggable={false}
                className={cn(
                  "group/il relative isolate flex h-[21rem] flex-col justify-end overflow-hidden rounded-2xl border p-4 outline-none transition-[border-color,transform,translate,scale] duration-150 ease-out-strong focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.985] hover:border-primary/60 md:h-[23rem]",
                  photo ? "bg-primary text-white" : "bg-secondary"
                )}
              >
                {photo ? (
                  <>
                    <Image
                      src={`/foto/il/${p.slug}.jpg`}
                      alt=""
                      fill
                      sizes="(min-width: 768px) 264px, 232px"
                      draggable={false}
                      className="-z-10 object-cover transition-transform duration-700 ease-out-strong group-hover/il:scale-105"
                    />
                    <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/20 to-black/0" />
                  </>
                ) : p.map ? (
                  <ProvinceDotMap map={p.map} />
                ) : null}
                <span className="absolute top-3.5 left-3.5 inline-flex h-8 items-baseline gap-1 rounded-full bg-background px-3 pt-[0.3125rem] text-foreground">
                  <span className="font-display text-base leading-none font-bold tabular-nums">{formatCount(p.count)}</span>
                  <span className="text-xs text-muted-foreground">{c.countSuffix}</span>
                </span>
                <span className="flex items-end justify-between gap-2">
                  <span className={cn("font-display text-2xl leading-tight font-semibold text-balance", !photo && "text-foreground")}>{p.name}</span>
                  <ArrowRight
                    aria-hidden="true"
                    className={cn("mb-1 size-5 shrink-0 transition-transform duration-150 group-hover/il:translate-x-0.5", photo ? "text-white" : "text-primary")}
                  />
                </span>
              </Link>
            </li>
          )
        })}
      </Carousel>
    </Reveal>
  )
}

export function ProvinceCarouselSkeleton() {
  return (
    <div aria-hidden="true" className="py-12 md:py-20">
      <div className="px-safe mx-auto max-w-6xl">
        <div className="h-9 w-64 rounded bg-secondary" />
        <div className="mt-3 h-5 w-96 max-w-full rounded bg-secondary" />
      </div>
      <div className="bleed-track mt-6 flex gap-4 overflow-hidden pb-2">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="h-[21rem] w-[14.5rem] shrink-0 rounded-2xl bg-secondary md:h-[23rem] md:w-[16.5rem]" />
        ))}
      </div>
    </div>
  )
}
