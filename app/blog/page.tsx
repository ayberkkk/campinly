import type { Metadata } from "next"
import { BLOG_KEYWORDS } from "@/lib/seo/keywords"

import { PostMosaic } from "@/components/blog/post-cards"
import { TopicNav } from "@/components/blog/topic-nav"
import { JsonLd } from "@/components/seo/json-ld"
import { SHARE_IMAGE } from "@/lib/seo/share-image"
import { absoluteUrl, breadcrumbJsonLd, siteBase } from "@/lib/seo/jsonld"
import { listBlogPosts } from "@/lib/services/blog"

const TITLE = "Kamp blogu: rotalar, ekipman ve ilk kamp rehberi"
const DESCRIPTION = "Türkiye'de kamp yapmak isteyenler için rotalar, çadır ve karavan hazırlığı, kurallar. Her yazı haritadaki gerçek kamp alanlarına bağlanır."

export async function generateMetadata(): Promise<Metadata> {
  const posts = await listBlogPosts()
  return {
    title: TITLE,
    description: DESCRIPTION,
    keywords: BLOG_KEYWORDS,
    alternates: { canonical: "/blog" },
    openGraph: { type: "website", locale: "tr_TR", siteName: "Campinly", title: TITLE, description: DESCRIPTION, url: "/blog", images: [posts[0]?.coverUrl ?? SHARE_IMAGE] },
    robots: posts.length ? undefined : { index: false, follow: true },
  }
}

export default async function BlogPage() {
  const posts = await listBlogPosts()
  return (
    <div className="px-safe mx-auto w-full max-w-6xl pt-8 pb-16 md:pt-14 md:pb-24">
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: "Ana sayfa", path: "/" },
            { name: "Blog", path: "/blog" },
          ]),
          {
            "@context": "https://schema.org",
            "@type": "Blog",
            "@id": absoluteUrl("/blog#blog"),
            name: "Campinly kamp blogu",
            description: DESCRIPTION,
            url: absoluteUrl("/blog"),
            inLanguage: "tr",
            publisher: { "@type": "Organization", "@id": `${siteBase()}/#organization`, name: "Campinly" },
            blogPost: posts.slice(0, 10).map((p) => ({ "@type": "BlogPosting", headline: p.title, url: absoluteUrl(`/blog/${p.slug}`), datePublished: p.publishedAt, image: absoluteUrl(p.coverUrl) })),
          },
        ]}
      />
      <h1 className="font-display text-[clamp(2.5rem,1.8rem+3.4vw,4.75rem)] leading-[1.02] font-bold tracking-[-0.03em] text-primary">Kamp blogu</h1>
      <p className="mt-3 max-w-[52ch] text-lg text-pretty text-muted-foreground">
        Nereye gideceğini, ne götüreceğini ve neye dikkat edeceğini anlatan yazılar. Altlarındaki kamp alanları haritadan canlı gelir.
      </p>
      <TopicNav />
      <div className="mt-10 md:mt-14">
        {posts.length ? <PostMosaic posts={posts} priority /> : <p className="rounded-3xl bg-secondary p-8 text-lg">Henüz yazı yok. İlk yazılar yolda.</p>}
      </div>
    </div>
  )
}
