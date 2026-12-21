import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { ArrowRight, ChevronDown } from "lucide-react"
import { blogPostKeywords } from "@/lib/seo/keywords"

import { BlogBody } from "@/components/blog/blog-body"
import { formatBlogDay, PostTile } from "@/components/blog/post-cards"
import { CampCard } from "@/components/campsite/camp-card"
import { ShareButton } from "@/components/campsite/share-button"
import { JsonLd } from "@/components/seo/json-ld"
import { buttonVariants } from "@/components/ui/button"
import { blogCampsHref, blogHeadings, type BlogHeading } from "@/lib/content/blog"
import { blogPostingJsonLd, breadcrumbJsonLd } from "@/lib/seo/jsonld"
import { blogCamps, getBlogPost, mediaBase, relatedBlogPosts, type BlogArticle } from "@/lib/services/blog"
import { formatCount } from "@/lib/ui/campsite-format"

/** Bilinmeyen ya da taslak yazı için gerçek 404; rota bu yüzden bilinçli olarak engelleyici. */
export const instant = false

const load = async (params: PageProps<"/blog/[slug]">["params"]) => {
  const { slug } = await params
  return /^[a-z0-9-]{1,80}$/.test(slug) ? getBlogPost(slug) : null
}

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const post = await load(params)
  if (!post) return { title: "Yazı bulunamadı", robots: { index: false, follow: false } }
  const url = `/blog/${post.slug}`
  return {
    // Yazı başlıkları uzun; site eki arama sonucunda soruyu kestirmesin
    title: { absolute: post.title },
    description: post.excerpt,
    keywords: blogPostKeywords(post.title, post.topic.name),
    alternates: { canonical: url },
    robots: { index: true, follow: true, "max-image-preview": "large" },
    openGraph: {
      type: "article",
      locale: "tr_TR",
      siteName: "Campinly",
      title: post.title,
      description: post.excerpt,
      url,
      images: [{ url: post.coverUrl, alt: post.coverAlt }],
      publishedTime: post.publishedAt,
      modifiedTime: post.revisedAt ?? undefined,
      section: post.topic.name,
    },
    twitter: { card: "summary_large_image", title: post.title, description: post.excerpt, images: [post.coverUrl] },
  }
}

const crumb = "inline-flex min-h-11 items-center rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"

export default async function BlogPostPage({ params }: PageProps<"/blog/[slug]">) {
  const post = await load(params)
  if (!post) notFound()
  const headings = blogHeadings(post.body).filter((h) => h.depth === 2)
  const revised = post.revisedAt && formatBlogDay(post.revisedAt) !== formatBlogDay(post.publishedAt) ? post.revisedAt : null
  return (
    <>
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: "Ana sayfa", path: "/" },
            { name: "Blog", path: "/blog" },
            { name: post.topic.name, path: `/blog/konu/${post.topic.slug}` },
            { name: post.title, path: `/blog/${post.slug}` },
          ]),
          blogPostingJsonLd({ title: post.title, description: post.excerpt, path: `/blog/${post.slug}`, image: post.coverUrl, topic: post.topic.name, publishedAt: post.publishedAt, modifiedAt: post.revisedAt }),
        ]}
      />
      <article className="px-safe mx-auto w-full max-w-6xl pt-6 md:pt-10">
        <header>
          <nav aria-label="Konum yolu">
            <ol className="flex flex-wrap items-center gap-x-2 text-[0.9375rem] font-medium text-muted-foreground">
              <li>
                <Link href="/blog" className={crumb}>
                  Blog
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li>
                <Link href={`/blog/konu/${post.topic.slug}`} className={`${crumb} font-semibold text-primary`}>
                  {post.topic.name}
                </Link>
              </li>
            </ol>
          </nav>
          <h1 className="mt-2 max-w-[20ch] font-display text-[clamp(2.25rem,1.5rem+3.6vw,4.5rem)] leading-[1.04] font-bold tracking-[-0.03em] text-balance">{post.title}</h1>
          <p className="mt-4 max-w-[58ch] text-lg text-pretty text-muted-foreground md:text-xl">{post.excerpt}</p>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <p className="flex flex-wrap gap-x-5 gap-y-1 text-[0.9375rem] text-muted-foreground">
              <span className="font-semibold text-foreground">Campinly ekibi</span>
              <time dateTime={post.publishedAt}>{formatBlogDay(post.publishedAt)}</time>
              {revised ? (
                <span>
                  <time dateTime={revised}>{formatBlogDay(revised)}</time> tarihinde güncellendi
                </span>
              ) : null}
              <span>{post.minutes} dakikada okunur</span>
            </p>
            <ShareButton title={post.title} className="h-11 flex-row gap-2 rounded-full bg-secondary px-4 text-[0.9375rem] font-semibold" />
          </div>
        </header>
        <div className="relative mt-7 aspect-[4/3] overflow-hidden rounded-3xl bg-secondary sm:aspect-[21/10] md:mt-9">
          <Image src={post.coverUrl} alt={post.coverAlt} fill priority sizes="(min-width: 1152px) 1104px, 100vw" className="object-cover" />
        </div>
        <div className="mt-9 grid gap-x-14 gap-y-8 pb-14 md:pb-20 lg:mt-14 lg:grid-cols-[14rem_minmax(0,46rem)]">
          {headings.length > 2 ? <Toc items={headings} /> : <div className="max-lg:hidden" />}
          <BlogBody mediaBase={mediaBase()}>{post.body}</BlogBody>
        </div>
      </article>
      <Suspense fallback={null}>
        <Camps post={post} />
      </Suspense>
      <Related post={post} />
    </>
  )
}

function Toc({ items }: { items: BlogHeading[] }) {
  const list = (
    <ol className="flex flex-col">
      {items.map((h) => (
        <li key={h.id}>
          <a
            href={`#${h.id}`}
            className="inline-flex min-h-11 items-center rounded-sm py-1.5 leading-snug font-medium text-foreground/80 underline-offset-4 outline-none hover:text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 lg:min-h-9"
          >
            {h.text}
          </a>
        </li>
      ))}
    </ol>
  )
  return (
    <>
      <details className="group/dizin rounded-3xl bg-secondary lg:hidden">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between rounded-3xl px-5 font-display text-lg font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
          Bu yazıda
          <ChevronDown aria-hidden="true" className="size-5 transition-[rotate] duration-200 ease-out-strong group-open/dizin:rotate-180" />
        </summary>
        <nav aria-label="Bu yazıda" className="px-5 pb-4">
          {list}
        </nav>
      </details>
      <nav aria-label="Bu yazıda" className="max-lg:hidden">
        <div className="sticky top-28">
          <p className="mb-1.5 font-display text-lg font-semibold">Bu yazıda</p>
          {list}
        </div>
      </nav>
    </>
  )
}

/** Yazıyı haritaya bağlayan bölüm: seçilen il/özellikteki gerçek kamp alanları */
async function Camps({ post }: { post: BlogArticle }) {
  const href = blogCampsHref(post.campProvince, post.campFeature)
  if (!href) return null
  const { items, total } = await blogCamps(post.campProvince, post.campFeature)
  if (!items.length) return null
  return (
    <section aria-labelledby="yazi-kamplar" className="bg-secondary">
      <div className="px-safe mx-auto w-full max-w-6xl py-14 md:py-20">
        <h2 id="yazi-kamplar" className="text-title font-semibold">
          Bu yazıya uyan kamp alanları
        </h2>
        <p className="mt-1.5 max-w-[60ch] text-muted-foreground">Haritadaki {formatCount(total)} alandan öne çıkanlar. Gitmeden önce alanı arayıp doğrula.</p>
        <ul className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((c) => (
            <li key={c.slug} className="grid">
              <CampCard item={c} />
            </li>
          ))}
        </ul>
        <Link href={href} className={buttonVariants({ size: "lg", className: "mt-8 w-full rounded-full sm:w-auto sm:px-7" })}>
          {formatCount(total)} alanın hepsini gör
          <ArrowRight aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}

async function Related({ post }: { post: BlogArticle }) {
  const posts = await relatedBlogPosts(post.slug, post.topic.slug)
  return (
    <section aria-labelledby="yazi-devam" className="px-safe mx-auto w-full max-w-6xl py-14 md:py-20">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h2 id="yazi-devam" className="text-title font-semibold">
          {posts.length ? "Okumaya devam et" : "Aklına takılan mı var?"}
        </h2>
        <Link href="/forum" className="prose-link inline-flex min-h-11 items-center font-semibold">
          Soruyu forumda sor
        </Link>
      </div>
      {posts.length ? (
        <div className="mt-7 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((p) => (
            <PostTile key={p.slug} post={p} as="h3" />
          ))}
        </div>
      ) : null}
    </section>
  )
}
