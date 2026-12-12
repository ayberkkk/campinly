import Image from "next/image"
import Link from "next/link"
import { ArrowRight } from "lucide-react"

import { ContourLines } from "@/components/brand/contour"
import { AmenityRow } from "@/components/campsite/amenity-row"
import { RatingStamp } from "@/components/campsite/rating-stamp"
import { CampIcon } from "@/components/icons/camp-icons"
import { Carousel } from "@/components/landing/carousel"
import type { FeaturedCamp } from "@/components/landing/featured"
import { Reveal } from "@/components/landing/reveal"
import type { LandingContent } from "@/content/landing"
import { FEE_LABEL, KIND_LABEL } from "@/lib/ui/campsite-format"
import { cn } from "@/lib/utils"

/**
 * Fotoğrafı olmayan alan için arazi şeridi: kot çizgileri, ücrete göre ton (ücretsiz sarı, ücretli yeşil, bilinmiyor nötr),
 * solda patika işareti ve tür simgesi. Dekoratiftir; fotoğraf gelince yerini ona bırakır.
 */
function TerrainBand({ kind, fee }: { kind: FeaturedCamp["kind"]; fee: FeaturedCamp["fee"] }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative isolate h-full w-full overflow-hidden",
        fee === "FREE" ? "bg-ember/30" : fee === "PAID" ? "bg-accent" : "bg-secondary"
      )}
    >
      <ContourLines animate={false} className="absolute inset-0 -z-10 size-full opacity-90" />
      <span className="absolute top-4 bottom-12 left-4 w-3.5 overflow-hidden rounded-[5px] bg-primary">
        <span className="absolute inset-x-0 top-1/2 h-1/3 -translate-y-1/2 bg-background" />
      </span>
      <span className="absolute bottom-3.5 left-4 flex size-11 items-center justify-center rounded-full bg-background text-primary ring-1 ring-border">
        <CampIcon name={kind === "CARAVAN_SITE" ? "caravan" : "tent"} className="size-6" />
      </span>
    </div>
  )
}

export function FeaturedCamps({ c, carousel, camps }: { c: LandingContent["featured"]; carousel: LandingContent["carousel"]; camps: FeaturedCamp[] }) {
  if (camps.length === 0) return null
  return (
    <Reveal as="section" kind="stagger" aria-labelledby="oneciklan-baslik" className="border-y bg-secondary/70 py-12 md:py-20">
      <Carousel
        label={c.carouselLabel}
        prevLabel={carousel.prev}
        nextLabel={carousel.next}
        header={
          <div>
            <h2 id="oneciklan-baslik" className="text-title font-semibold">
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
        {camps.map((k, i) => (
          <li key={k.slug} style={{ "--i": Math.min(i, 5) } as React.CSSProperties} className="rv w-[17.5rem] shrink-0 snap-start sm:w-[19.5rem]">
            <article className="group/camp relative flex h-full flex-col rounded-2xl border bg-card transition-[border-color,transform,translate,scale] duration-150 ease-out-strong has-[a:hover]:border-primary/60 has-[a:active]:scale-[0.99] has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring/50">
              <div className="relative h-36 overflow-hidden rounded-t-2xl border-b">
                {k.coverPhotoUrl ? (
                  <Image
                    src={k.coverPhotoUrl}
                    alt=""
                    fill
                    sizes="312px"
                    draggable={false}
                    className="object-cover transition-transform duration-700 ease-out-strong group-hover/camp:scale-105"
                  />
                ) : (
                  <TerrainBand kind={k.kind} fee={k.fee} />
                )}
              </div>
              <div className="absolute top-[6.5rem] right-4 rounded-full bg-card p-1">
                <RatingStamp avg={k.ratingAvg} count={k.ratingCount} size="md" />
              </div>
              <div className="flex flex-1 flex-col p-4 pt-3.5">
                <p className="text-[0.8125rem] text-muted-foreground">{KIND_LABEL[k.kind]}</p>
                <h3 className="mt-0.5 pr-14 font-display text-xl leading-tight font-semibold text-balance">
                  <Link
                    href={`/kamp/${k.slug}`}
                    draggable={false}
                    className="rounded-sm outline-none after:absolute after:inset-0 after:content-[''] hover:underline"
                  >
                    {k.title}
                  </Link>
                </h3>
                {k.place ? <p className="mt-1 text-[0.9375rem] leading-tight text-muted-foreground">{k.place}</p> : null}
                <div className="mt-auto flex flex-col items-start gap-3 pt-4">
                  <AmenityRow item={k} max={5} className="min-w-0" />
                  <span
                    className={cn(
                      "inline-flex h-7 shrink-0 items-center rounded-full px-2.5 text-[0.8125rem] font-semibold",
                      k.fee === "FREE" ? "bg-ember text-ember-foreground" : "bg-secondary text-secondary-foreground"
                    )}
                  >
                    {FEE_LABEL[k.fee]}
                  </span>
                </div>
              </div>
            </article>
          </li>
        ))}
      </Carousel>
    </Reveal>
  )
}

export function FeaturedSkeleton() {
  return (
    <div aria-hidden="true" className="border-y bg-secondary/70 py-12 md:py-20">
      <div className="px-safe mx-auto max-w-6xl">
        <div className="h-9 w-64 rounded bg-secondary" />
        <div className="mt-3 h-5 w-96 max-w-full rounded bg-secondary" />
      </div>
      <div className="bleed-track mt-6 flex gap-4 overflow-hidden pb-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-[19rem] w-[17.5rem] shrink-0 rounded-2xl bg-card sm:w-[19.5rem]" />
        ))}
      </div>
    </div>
  )
}
