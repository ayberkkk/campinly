import Link from "next/link"
import { LocateFixed } from "lucide-react"

import { HeroSearch } from "@/components/landing/hero-search"
import { HeroSlider } from "@/components/landing/hero-slider"
import { buttonVariants } from "@/components/ui/button"
import type { LandingContent } from "@/content/landing"

/** Başlığın son kısmı (`accent`) sarı patika çizgisiyle vurgulanır: renk değil, ağırlık ve çizgi. */
function Title({ title, accent }: { title: string; accent: string }) {
  const i = title.endsWith(accent) ? title.length - accent.length : -1
  if (i < 0) return <>{title}</>
  return (
    <>
      {title.slice(0, i)}
      <span className="underline decoration-ember decoration-[0.07em] underline-offset-[0.14em] [text-decoration-skip-ink:none]">{accent}</span>
    </>
  )
}

export function Hero({ c }: { c: LandingContent["hero"] }) {
  return (
    <HeroSlider c={c.carousel}>
      <h1 id="ana-baslik" className="max-w-[15ch] text-hero font-bold text-balance text-white">
        <Title title={c.title} accent={c.accent} />
      </h1>
      <p className="mt-4 hidden max-w-[48ch] text-lg leading-relaxed text-pretty text-white/90 sm:block md:text-xl">{c.lead}</p>
      <div className="mt-5 sm:mt-7">
        <HeroSearch label={c.search.label} placeholder={c.search.placeholder} />
      </div>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Link href={c.primary.href} className={buttonVariants({ size: "lg", variant: "ember", className: "w-full sm:w-auto sm:px-7" })}>
          {c.primary.label}
        </Link>
        <Link
          href={c.nearby.href}
          className={buttonVariants({
            size: "lg",
            variant: "outline",
            className: "w-full border-transparent bg-white/20 text-white backdrop-blur-sm hover:bg-white hover:text-foreground sm:w-auto sm:px-6",
          })}
        >
          <LocateFixed aria-hidden="true" data-icon="inline-start" />
          {c.nearby.label}
        </Link>
      </div>
    </HeroSlider>
  )
}
