import Image from "next/image"
import Link from "next/link"
import { ArrowRight } from "lucide-react"

import { RatingStamp } from "@/components/campsite/rating-stamp"
import type { FeaturedCamp } from "@/components/landing/featured"
import { samplePhotos } from "@/components/landing/province-photos"
import { Reveal } from "@/components/landing/reveal"
import { ScatterBoard } from "@/components/landing/scatter-board"
import type { LandingContent } from "@/content/landing"
import { FEE_LABEL } from "@/lib/ui/campsite-format"
import { cn } from "@/lib/utils"

/** Dağınıklık sabittir (sunucu ve istemci aynı çizer): eğim (derece), masaüstünde ve mobilde aşağı kayma (rem) */
const SCATTER = [
  { r: -5, y: 1.5, my: 0 },
  { r: 3, y: 0, my: 1.5 },
  { r: -2, y: 3, my: 0.5 },
  { r: 5, y: 0.75, my: 2 },
  { r: -4, y: 2.25, my: 0 },
  { r: 4, y: 0.5, my: 1.25 },
  { r: -3, y: 2.75, my: 0.5 },
  { r: 2, y: 0, my: 2 },
  { r: -6, y: 2, my: 0 },
  { r: 4, y: 1, my: 1.5 },
]

/** Giriş: kart en yakın kenardan dönerek gelir (Vengeance UI "Image Scatter" deseni; rastgelelik yerine sabit değer). */
const ENTER = [
  { x: "-22rem", y: "-3rem", r: -42 },
  { x: "-6rem", y: "-24rem", r: 28 },
  { x: "2rem", y: "-26rem", r: -24 },
  { x: "8rem", y: "-24rem", r: 34 },
  { x: "22rem", y: "-2rem", r: 46 },
  { x: "-22rem", y: "5rem", r: 38 },
  { x: "-6rem", y: "24rem", r: -30 },
  { x: "1rem", y: "26rem", r: 26 },
  { x: "7rem", y: "24rem", r: -36 },
  { x: "22rem", y: "6rem", r: -44 },
]

const CARD = "w-[calc(50%-0.25rem)] sm:w-[calc(33.333%-0.5rem)] lg:w-[calc(20%-0.125rem)]"
/** Altı ve daha az kartta masaüstünde tek sıra: kartlar hafif üst üste biner, alt satırda tek kart kalmaz */
const ONE_ROW = "lg:-mx-3 lg:w-[calc(16.6%+1.5rem)]"
const BOARD = "mt-8 flex flex-wrap items-start justify-center gap-x-2 gap-y-4 pb-8 lg:gap-x-0 lg:gap-y-2 lg:pb-12"

/** Öne çıkan alanlar: masaya saçılmış fotoğraflar. Kampın fotoğrafı yoksa doğa görseli konur; bunu kart başına etiket değil, alttaki tek satır söyler. */
export function FeaturedCamps({ c, camps }: { c: LandingContent["featured"]; camps: FeaturedCamp[] }) {
  if (camps.length === 0) return null
  const samples = samplePhotos(camps.map((k) => ({ provinceSlug: k.provinceSlug, nearSea: k.amenities.nearSea === true, hasCover: k.coverPhotoUrl !== null })))
  return (
    <Reveal as="section" kind="stagger" aria-labelledby="oneciklan-baslik" className="overflow-hidden bg-secondary/70 py-12 md:py-20">
      <div className="px-safe mx-auto max-w-6xl">
        <div className="flex flex-col items-start gap-x-8 gap-y-2 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 id="oneciklan-baslik" className="text-title font-semibold">
              {c.heading}
            </h2>
            <p className="mt-1.5 max-w-[56ch] text-pretty text-muted-foreground">{c.lead}</p>
          </div>
          <Link href={c.allLink.href} className="inline-flex h-11 shrink-0 items-center gap-1.5 font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">
            {c.allLink.label}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>

        <ScatterBoard label={c.heading} className={BOARD}>
          {camps.map((k, i) => {
            const s = SCATTER[i % SCATTER.length]
            const sample = samples[i]
            return (
              <li
                key={k.slug}
                data-card=""
                style={{ "--i": Math.min(i, 6), "--r": `${s.r}deg`, "--y": `${s.y}rem`, "--my": `${s.my}rem`, "--fx": ENTER[i % ENTER.length].x, "--fy": ENTER[i % ENTER.length].y, "--fr": `${ENTER[i % ENTER.length].r}deg` } as React.CSSProperties}
                className={cn("rv scatter-card group/kart relative [--dy:var(--my)] hover:z-40! has-[a:focus-visible]:z-40! lg:[--dy:var(--y)]", CARD, camps.length <= 6 && ONE_ROW, i >= 6 && "max-lg:hidden")}
              >
                <article className="relative translate-y-(--dy) rotate-(--r) rounded-xl bg-card p-2 pb-3.5 shadow-[0_1px_2px_rgb(16_38_28/0.12),0_10px_24px_-8px_rgb(16_38_28/0.28)] transition-[translate,rotate,scale] duration-200 ease-out-strong group-hover/kart:rotate-0 group-hover/kart:scale-[1.03] has-[a:active]:scale-[0.98] has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring/50 group-data-[dragging]/kart:scale-[1.05]! motion-reduce:transition-none [@media(pointer:fine)]:cursor-grab group-data-[dragging]/kart:cursor-grabbing sm:p-2.5 sm:pb-4">
                  <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-secondary">
                    <Image src={k.coverPhotoUrl ?? sample ?? ""} alt="" fill sizes="(min-width: 1024px) 230px, (min-width: 640px) 33vw, 50vw" draggable={false} className="object-cover" />
                    <span
                      className={cn(
                        "absolute top-2 left-2 inline-flex h-7 items-center rounded-full px-2.5 text-[0.8125rem] font-semibold",
                        k.fee === "FREE" ? "bg-ember text-ember-foreground" : "bg-background text-foreground"
                      )}
                    >
                      {FEE_LABEL[k.fee]}
                    </span>
                  </div>
                  <div className="absolute right-3.5 -mt-9 rounded-full bg-card p-1">
                    <RatingStamp avg={k.ratingAvg} count={k.ratingCount} size="sm" />
                  </div>
                  <h3 className="mt-3 pr-3 pl-1 font-display text-base leading-tight font-semibold text-pretty hyphens-auto sm:text-[1.0625rem]">
                    <Link href={`/kamp/${k.slug}`} draggable={false} className="outline-none after:absolute after:inset-0 after:content-['']">
                      {k.title}
                    </Link>
                  </h3>
                  {k.place ? <p className="mt-1 px-1 text-sm leading-tight text-muted-foreground">{k.place}</p> : null}
                </article>
              </li>
            )
          })}
        </ScatterBoard>
        {samples.some(Boolean) ? <p className="text-center text-sm text-muted-foreground">Henüz fotoğrafı olmayan alanlarda genel doğa kareleri gösterilir.</p> : null}
      </div>
    </Reveal>
  )
}

export function FeaturedSkeleton() {
  return (
    <div aria-hidden="true" className="overflow-hidden bg-secondary/70 py-12 md:py-20">
      <div className="px-safe mx-auto max-w-6xl">
        <div className="h-9 w-64 rounded bg-secondary" />
        <div className="mt-3 h-5 w-96 max-w-full rounded bg-secondary" />
        <div className={BOARD}>
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className={cn("aspect-[2/3] rounded-xl bg-card", CARD, ONE_ROW)} />
          ))}
        </div>
      </div>
    </div>
  )
}
