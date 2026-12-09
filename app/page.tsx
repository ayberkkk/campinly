import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { Suspense } from "react"

import { AccountDeletedNotice } from "@/components/landing/account-deleted-notice"
import { CommunityActions, CommunityActionsView } from "@/components/landing/community-actions"
import { getLandingData } from "@/components/landing/data"
import { getFeaturedCamps } from "@/components/landing/featured"
import { FeaturedCamps, FeaturedSkeleton } from "@/components/landing/featured-camps"
import { ForumLatest, ForumLatestSkeleton } from "@/components/landing/forum-latest"
import { Hero } from "@/components/landing/hero"
import { MapSection, MapSectionSkeleton } from "@/components/landing/map-section"
import { ProvinceCarousel, ProvinceCarouselSkeleton } from "@/components/landing/province-carousel"
import { Reveal } from "@/components/landing/reveal"
import { Assurances, CommunityTeaser, Explore, Faq, Prep, SourcesNote, Trail } from "@/components/landing/sections"
import { buttonVariants } from "@/components/ui/button"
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

/** Hero ve harita bölümü dışındaki içerik sütunu */
const column = "px-safe mx-auto w-full max-w-6xl"

export default function LandingPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd).replace(/</g, "\\u003c") }} />
      <Suspense fallback={null}>
        <AccountDeletedNotice />
      </Suspense>

      <Hero c={landing.hero} />
      <Assurances items={landing.hero.assurances} />

      <Suspense fallback={<MapSectionSkeleton c={landing.mapSection} />}>
        <MapBlock />
      </Suspense>
      <Suspense fallback={<ProvinceCarouselSkeleton />}>
        <Provinces />
      </Suspense>
      <Suspense fallback={<FeaturedSkeleton />}>
        <Featured />
      </Suspense>

      <div className={`${column} flex flex-col gap-16 py-14 md:gap-24 md:py-24`}>
        <Explore c={landing.explore} />
        <Trail c={landing.how} />
        <Prep c={landing.prep} />
        <CommunityTeaser
          c={landing.community}
          actions={
            <Suspense fallback={<CommunityActionsView c={landing.community} member={false} />}>
              <CommunityActions c={landing.community} />
            </Suspense>
          }
          forum={
            <Suspense fallback={<ForumLatestSkeleton c={landing.forum} />}>
              <ForumLatest c={landing.forum} />
            </Suspense>
          }
        />
        <Faq c={landing.faq} />
        <SourcesNote c={landing.sources} />
      </div>

      <section aria-labelledby="son-baslik" className="relative isolate overflow-hidden bg-primary">
        <Image src="/foto/hero.jpg" alt="" fill sizes="100vw" className="-z-10 object-cover object-[50%_65%]" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-black/75 via-black/50 to-black/10" />
        <Reveal kind="rise" className="px-safe mx-auto flex max-w-6xl flex-col items-start gap-4 py-20 md:py-28">
          <h2 id="son-baslik" className="text-title font-semibold text-white">
            {landing.finalCta.heading}
          </h2>
          <p className="max-w-[48ch] text-white/90">{landing.finalCta.body}</p>
          <Link href={landing.finalCta.button.href} className={buttonVariants({ size: "lg", variant: "ember", className: "w-full sm:w-auto" })}>
            {landing.finalCta.button.label}
          </Link>
        </Reveal>
      </section>
    </>
  )
}

async function MapBlock() {
  const data = await getLandingData()
  return <MapSection c={landing.mapSection} hero={landing.hero} figures={landing.figures} data={data} />
}

async function Provinces() {
  const data = await getLandingData()
  return <ProvinceCarousel c={landing.provinces} carousel={landing.carousel} data={data} />
}

async function Featured() {
  const camps = await getFeaturedCamps()
  return <FeaturedCamps c={landing.featured} carousel={landing.carousel} camps={camps} />
}
