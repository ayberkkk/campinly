import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { blogTopicKeywords } from "@/lib/seo/keywords"

import { PostMosaic } from "@/components/blog/post-cards"
import { TopicNav } from "@/components/blog/topic-nav"
import { JsonLd } from "@/components/seo/json-ld"
import { blogTopic } from "@/lib/content/blog"
import { breadcrumbJsonLd } from "@/lib/seo/jsonld"
import { listBlogPosts } from "@/lib/services/blog"

/** Bilinmeyen ya da boş konu için gerçek 404; rota bu yüzden bilinçli olarak engelleyici. */
export const instant = false

async function load(params: PageProps<"/blog/konu/[konu]">["params"]) {
  const topic = blogTopic((await params).konu)
  const posts = topic ? await listBlogPosts(topic.slug) : []
  return topic && posts.length ? { topic, posts } : null
}

export async function generateMetadata({ params }: PageProps<"/blog/konu/[konu]">): Promise<Metadata> {
  const data = await load(params)
  if (!data) return { title: "Konu bulunamadı", robots: { index: false, follow: false } }
  const { topic, posts } = data
  const title = `${topic.name}: kamp yazıları`
  const url = `/blog/konu/${topic.slug}`
  return {
    title,
    description: topic.lead,
    keywords: blogTopicKeywords(topic.name),
    alternates: { canonical: url },
    openGraph: { type: "website", locale: "tr_TR", siteName: "Campinly", title, description: topic.lead, url, images: [posts[0].coverUrl] },
  }
}

export default async function BlogTopicPage({ params }: PageProps<"/blog/konu/[konu]">) {
  const data = await load(params)
  if (!data) notFound()
  const { topic, posts } = data
  return (
    <div className="px-safe mx-auto w-full max-w-6xl pt-8 pb-16 md:pt-14 md:pb-24">
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Ana sayfa", path: "/" },
          { name: "Blog", path: "/blog" },
          { name: topic.name, path: `/blog/konu/${topic.slug}` },
        ])}
      />
      <h1 className="font-display text-[clamp(2.25rem,1.7rem+2.8vw,4rem)] leading-[1.04] font-bold tracking-[-0.028em] text-primary">{topic.name}</h1>
      <p className="mt-3 max-w-[52ch] text-lg text-pretty text-muted-foreground">{topic.lead}</p>
      <TopicNav current={topic.slug} />
      <div className="mt-10 md:mt-14">
        <PostMosaic posts={posts} priority />
      </div>
    </div>
  )
}
