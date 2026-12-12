import Link from "next/link"
import { ArrowRight } from "lucide-react"

import { PostMosaic } from "@/components/blog/post-cards"
import type { LandingContent } from "@/content/landing"
import { listBlogPosts } from "@/lib/services/blog"

/** Ana sayfada blogun son üç yazısı. Yazı yoksa bölüm hiç çizilmez. */
export async function BlogLatest({ c }: { c: LandingContent["blog"] }) {
  const posts = (await listBlogPosts()).slice(0, 3)
  if (!posts.length) return null
  return (
    <section aria-labelledby="blog-baslik">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h2 id="blog-baslik" className="text-title font-semibold">
            {c.heading}
          </h2>
          <p className="mt-1.5 max-w-[56ch] text-pretty text-muted-foreground">{c.lead}</p>
        </div>
        <Link href={c.allLink.href} className="prose-link inline-flex min-h-11 items-center gap-1.5 font-semibold">
          {c.allLink.label}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <div className="mt-8">
        <PostMosaic posts={posts} as="h3" />
      </div>
    </section>
  )
}
