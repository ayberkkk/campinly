import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { Suspense } from "react"
import { LocateFixed } from "lucide-react"

import { ContourLines } from "@/components/brand/contour"
import { CommunityActions, CommunityActionsView } from "@/components/landing/community-actions"
import { getLandingData } from "@/components/landing/data"
import { HeroMap } from "@/components/landing/hero-map"
import { Assurances, CommunityTeaser, Explore, Faq, Figures, Prep, ProvinceSheets, SourcesNote, Trail } from "@/components/landing/sections"
import { buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { landing } from "@/content/landing"

export const metadata: Metadata = {
  title: { absolute: landing.meta.title },
  description: landing.meta.description,
  alternates: { canonical: "/" },
  openGraph: { type: "website", locale: "tr_TR", siteName: "Campinly", title: landing.meta.ogTitle, description: landing.meta.ogDescription, url: "/" },
  twitter: { card: "summary", title: landing.meta.ogTitle, description: landing.meta.ogDescription },
}

const faqLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  inLanguage: "tr",
  mainEntity: landing.faq.items.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })),
}

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Campinly",
  inLanguage: "tr",
  description: landing.meta.description,
  potentialAction: {
    "@type": "SearchAction",
    target: { "@type": "EntryPoint", urlTemplate: "/kamp-alanlari?q={search_term_string}" },
    "query-input": "required name=search_term_string",
  },
}

export default function LandingPage() {
  const h = landing.hero
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd).replace(/</g, "\\u003c") }} />
      <section aria-labelledby="ana-baslik" className="relative isolate overflow-hidden border-b">
        <div className="px-safe mx-auto max-w-6xl pt-8 pb-8 md:pt-14 md:pb-12">
          <h1 id="ana-baslik" className="max-w-[16ch] text-display font-bold text-primary">
            {h.title}
          </h1>
          <p className="mt-4 max-w-[46ch] text-lg leading-relaxed text-muted-foreground">{h.lead}</p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link href={h.primary.href} className={buttonVariants({ size: "lg", className: "w-full sm:w-auto" })}>
              {h.primary.label}
            </Link>
            <Link href={h.nearby.href} className={buttonVariants({ size: "lg", variant: "ember", className: "w-full sm:w-auto" })}>
              <LocateFixed aria-hidden="true" data-icon="inline-start" />
              {h.nearby.label}
            </Link>
            <Link href={h.secondary.href} className="inline-flex h-12 items-center justify-center px-2 font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">
              {h.secondary.label}
            </Link>
          </div>

          <Assurances items={h.assurances} />

          <Suspense fallback={<HeroSkeleton />}>
            <HeroAndFigures />
          </Suspense>
        </div>
      </section>

      <div className="px-safe mx-auto flex w-full max-w-6xl flex-col gap-14 py-10 md:gap-20 md:py-16">
        <Trail c={landing.how} />
        <Explore c={landing.explore} />
        <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
          <Provinces />
        </Suspense>
        <Prep c={landing.prep} />
        <CommunityTeaser
          c={landing.community}
          actions={
            <Suspense fallback={<CommunityActionsView c={landing.community} member={false} />}>
              <CommunityActions c={landing.community} />
            </Suspense>
          }
        />
        <Faq c={landing.faq} />
        <SourcesNote c={landing.sources} />
      </div>

      <section aria-labelledby="son-baslik" className="relative isolate overflow-hidden bg-primary">
        <Image src="/foto/hero.jpg" alt="" fill sizes="100vw" className="-z-10 object-cover object-[50%_65%]" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-black/70 via-black/45 to-black/10" />
        <div className="px-safe mx-auto flex max-w-6xl flex-col items-start gap-4 py-16 md:py-24">
          <h2 id="son-baslik" className="text-title font-semibold text-white">
            {landing.finalCta.heading}
          </h2>
          <p className="max-w-[48ch] text-white/85">{landing.finalCta.body}</p>
          <Link href={landing.finalCta.button.href} className={buttonVariants({ size: "lg", variant: "ember", className: "w-full sm:w-auto" })}>
            {landing.finalCta.button.label}
          </Link>
        </div>
      </section>
    </>
  )
}

async function HeroAndFigures() {
  const data = await getLandingData()
  return (
    <div className="mt-8 flex flex-col gap-6 md:mt-10">
      <HeroMap data={data} ariaLabel={landing.hero.mapAriaLabel} caption={landing.hero.mapCaption} />
      <Figures c={landing.figures} data={data} />
    </div>
  )
}

async function Provinces() {
  const data = await getLandingData()
  return <ProvinceSheets c={landing.provinces} data={data} />
}

/** Aynı en-boy oranı ve plaka yükseklikleri: gerçek içerik gelince kayma yok. */
function HeroSkeleton() {
  return (
    <div className="mt-8 flex flex-col gap-6 md:mt-10" aria-hidden="true">
      <div className="relative isolate aspect-[1000/430] w-full overflow-hidden rounded-lg bg-secondary/60">
        <ContourLines animate={false} className="absolute inset-0 -z-10 size-full opacity-70" />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[6.25rem] rounded-lg" />
        ))}
      </div>
    </div>
  )
}
