import type { Metadata } from "next"
import { Suspense } from "react"
import { SITE_KEYWORDS } from "@/lib/seo/keywords"

import { AccountDeletedNotice } from "@/components/landing/account-deleted-notice"
import { BlogLatest } from "@/components/landing/blog-latest"
import { CommunityActions, CommunityActionsView } from "@/components/landing/community-actions"
import { getLandingData } from "@/components/landing/data"
import { getFeaturedCamps } from "@/components/landing/featured"
import { FeaturedCamps, FeaturedSkeleton } from "@/components/landing/featured-camps"
import { FinalCta } from "@/components/landing/final-cta"
import { ForumLatest, ForumLatestSkeleton } from "@/components/landing/forum-latest"
import { Hero } from "@/components/landing/hero"
import { MapSection, MapSectionSkeleton } from "@/components/landing/map-section"
import { MembershipActions, MembershipActionsView, MembershipSection } from "@/components/landing/membership"
import { ProvincesSection, ProvincesSkeleton } from "@/components/landing/provinces"
import { Assurances, CommunityTeaser, Explore, Faq, Prep, SourcesNote, Trail } from "@/components/landing/sections"
import type { LandingContent } from "@/content/landing"
import { INFO_EMAIL, SUPPORT_EMAIL } from "@/lib/contact"
import { absoluteUrl, siteBase } from "@/lib/seo/jsonld"
import { getLandingContent } from "@/lib/services/site-content"

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await getLandingContent()
  return {
    title: { absolute: meta.title },
    description: meta.description,
    keywords: SITE_KEYWORDS,
    alternates: { canonical: "/" },
    openGraph: { type: "website", locale: "tr_TR", siteName: "Campinly", title: meta.ogTitle, description: meta.ogDescription, url: "/" },
    twitter: { card: "summary", title: meta.ogTitle, description: meta.ogDescription },
  }
}

function structuredData(landing: LandingContent) {
  const site = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${siteBase()}/#website`,
    name: "Campinly",
    url: siteBase(),
    publisher: { "@id": `${siteBase()}/#organization` },
    inLanguage: "tr",
    description: landing.meta.description,
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${siteBase()}/kamp-alanlari?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  }
  const organization = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${siteBase()}/#organization`,
    name: "Campinly",
    url: siteBase(),
    logo: absoluteUrl("/icon.svg"),
    email: INFO_EMAIL,
    contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: SUPPORT_EMAIL, availableLanguage: "tr" },
  }
  const faq = landing.faq.items.length
    ? {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        inLanguage: "tr",
        mainEntity: landing.faq.items.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })),
      }
    : null
  return [site, organization, faq].filter(Boolean)
}

/** Hero ve harita bölümü dışındaki içerik sütunu */
const column = "px-safe mx-auto w-full max-w-6xl"

export default async function LandingPage() {
  const landing = await getLandingContent()
  return (
    <>
      {structuredData(landing).map((ld, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      ))}
      <Suspense fallback={null}>
        <AccountDeletedNotice />
      </Suspense>

      <Hero c={landing.hero} />
      <Assurances items={landing.hero.assurances} />
      <div className={`${column} pt-4 pb-14 md:pt-8 md:pb-20`}>
        <Explore c={landing.explore} />
      </div>

      <Suspense fallback={<MapSectionSkeleton c={landing.mapSection} />}>
        <MapBlock landing={landing} />
      </Suspense>
      <Suspense fallback={<ProvincesSkeleton />}>
        <Provinces landing={landing} />
      </Suspense>
      <Suspense fallback={<FeaturedSkeleton />}>
        <Featured landing={landing} />
      </Suspense>

      <div className={`${column} flex flex-col gap-16 py-14 md:gap-24 md:py-24`}>
        <Trail c={landing.how} />
        <MembershipSection
          c={landing.membership}
          actions={
            <Suspense fallback={<MembershipActionsView c={landing.membership} member={false} />}>
              <MembershipActions c={landing.membership} />
            </Suspense>
          }
        />
        <Prep c={landing.prep} />
        <BlogLatest c={landing.blog} />
      </div>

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

      <div className={`${column} flex flex-col gap-16 py-14 md:gap-24 md:py-24`}>
        <Faq c={landing.faq} />
        <SourcesNote c={landing.sources} />
      </div>

      <FinalCta c={landing.finalCta} />
    </>
  )
}

async function MapBlock({ landing }: { landing: LandingContent }) {
  const data = await getLandingData()
  return <MapSection c={landing.mapSection} hero={landing.hero} figures={landing.figures} data={data} />
}

async function Provinces({ landing }: { landing: LandingContent }) {
  const data = await getLandingData()
  return <ProvincesSection c={landing.provinces} data={data} />
}

async function Featured({ landing }: { landing: LandingContent }) {
  const camps = await getFeaturedCamps()
  return <FeaturedCamps c={landing.featured} camps={camps} />
}
