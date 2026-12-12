import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { cache, Suspense } from "react"
import { Lock, MapPin, Pin } from "lucide-react"

import { ForumCrumbs } from "@/components/forum/crumbs"
import { ForumPagination } from "@/components/forum/pagination"
import { PostCard } from "@/components/forum/post-card"
import { RelativeTime } from "@/components/forum/relative-time"
import { ReplyArea } from "@/components/forum/reply-area"
import { ReplyProvider } from "@/components/forum/reply-context"
import { ForumSkeleton } from "@/components/forum/skeleton"
import { TopicToolbar } from "@/components/forum/topic-toolbar"
import { JsonLd } from "@/components/seo/json-ld"
import { Skeleton } from "@/components/ui/skeleton"
import { forumTopicJsonLd } from "@/lib/seo/jsonld"
import { isDeletedAuthorUsername } from "@/lib/content/deleted-author"
import { getTopicPage, plainExcerpt } from "@/lib/services/forum"
import { parsePage } from "@/lib/validation/forum"
import { formatCount } from "@/lib/ui/campsite-format"

const load = cache(getTopicPage)

export async function generateMetadata({ params, searchParams }: PageProps<"/forum/[kategori]/[konu]">): Promise<Metadata> {
  const { kategori, konu } = await params
  const data = await load(kategori, konu, parsePage((await searchParams).sayfa))
  if (!data) return { title: "Konu bulunamadı", robots: { index: false, follow: false } }
  const t = data.topic
  const page = data.page
  const first = data.posts.find((p) => p.isFirstPost)
  const base = `/forum/${t.categorySlug}/${t.slug}`
  return {
    title: page > 1 ? `${t.title} (sayfa ${page})` : t.title,
    description: first ? plainExcerpt(first.body, 155) : `${t.categoryName} kategorisinde forum konusu.`,
    alternates: { canonical: page > 1 ? `${base}?sayfa=${page}` : base },
  }
}

export default function ForumTopicPage({ params, searchParams }: PageProps<"/forum/[kategori]/[konu]">) {
  return (
    <Suspense fallback={<ForumSkeleton />}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  )
}

async function Content({
  params,
  searchParams,
}: {
  params: PageProps<"/forum/[kategori]/[konu]">["params"]
  searchParams: PageProps<"/forum/[kategori]/[konu]">["searchParams"]
}) {
  const { kategori, konu } = await params
  const page = parsePage((await searchParams).sayfa)
  const data = await load(kategori, konu, page)
  if (!data) notFound()
  const { topic, posts, pageSize, totalPosts } = data
  const pages = Math.max(1, Math.ceil(totalPosts / Math.max(1, pageSize)))
  const base = `/forum/${topic.categorySlug}/${topic.slug}`
  const pagePostIds = posts.map((p) => p.id)
  const topicLite = { id: topic.id, locked: topic.locked, title: topic.title }

  return (
    <ReplyProvider>
      <JsonLd
        data={forumTopicJsonLd({
          title: topic.title,
          path: base,
          author: { name: topic.author.displayName || topic.author.username, path: isDeletedAuthorUsername(topic.author.username) ? null : `/u/${topic.author.username}` },
          publishedAt: topic.createdAt,
          replyCount: topic.replyCount,
        })}
      />
      <div className="px-safe mx-auto w-full max-w-6xl py-6 md:py-10">
      <div className="max-w-3xl">
        <ForumCrumbs items={[{ label: "Forum", href: "/forum" }, { label: topic.categoryName, href: `/forum/${topic.categorySlug}` }, { label: topic.title }]} />
        <header className="mt-2">
          <h1 className="text-title font-bold break-words text-primary">{topic.title}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            {topic.pinned ? (
              <span className="inline-flex items-center gap-1 font-medium text-primary">
                <Pin aria-hidden="true" className="size-3.5" />
                Sabitlenmiş
              </span>
            ) : null}
            {topic.locked ? (
              <span className="inline-flex items-center gap-1 font-medium">
                <Lock aria-hidden="true" className="size-3.5" />
                Kilitli
              </span>
            ) : null}
            <span>
              {topic.author.displayName || topic.author.username} açtı · <RelativeTime iso={topic.createdAt} /> ·{" "}
              <span className="tabular-nums">{formatCount(topic.replyCount)} yanıt</span>
            </span>
            {topic.campsite ? (
              <Link href={`/kamp/${topic.campsite.slug}`} className="inline-flex min-h-11 items-center gap-1 font-medium text-primary underline-offset-4 hover:underline">
                <MapPin aria-hidden="true" className="size-3.5" />
                {topic.campsite.name}
              </Link>
            ) : null}
          </p>
          <Suspense fallback={<Skeleton className="mt-4 h-11 w-36 rounded-full" />}>
            <TopicToolbar topicId={topic.id} pinned={topic.pinned} locked={topic.locked} postIds={pagePostIds} />
          </Suspense>
        </header>

        <section aria-labelledby="iletiler-baslik" className="mt-6">
          <h2 id="iletiler-baslik" tabIndex={-1} className="sr-only">
            İletiler
          </h2>
          <ol className="flex flex-col gap-3">
            {posts.map((p) => (
              <PostCard key={p.id} post={p} topic={topicLite} pagePostIds={pagePostIds} path={base} />
            ))}
          </ol>
        </section>

        <ForumPagination base={base} page={data.page} pages={pages} />

        <div className="mt-8">
          <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
            <ReplyArea topicId={topic.id} locked={topic.locked} base={base} totalPosts={totalPosts} />
          </Suspense>
        </div>
        </div>
      </div>
    </ReplyProvider>
  )
}
