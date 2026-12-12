import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { cache, Suspense } from "react"
import { Lock, MapPin, Pin } from "lucide-react"

import { ForumCrumbs } from "@/components/forum/crumbs"
import { ForumBanner } from "@/components/forum/page-banner"
import { ForumPagination } from "@/components/forum/pagination"
import { PostCard } from "@/components/forum/post-card"
import { RelativeTime } from "@/components/forum/relative-time"
import { ReplyArea } from "@/components/forum/reply-area"
import { ReplyProvider } from "@/components/forum/reply-context"
import { ForumFrame } from "@/components/forum/shell/forum-frame"
import { ForumSkeleton } from "@/components/forum/skeleton"
import { TopicList } from "@/components/forum/topic-list"
import { TopicToolbar } from "@/components/forum/topic-toolbar"
import { JsonLd } from "@/components/seo/json-ld"
import { Skeleton } from "@/components/ui/skeleton"
import { forumMetadata } from "@/lib/seo/forum-metadata"
import { breadcrumbJsonLd, forumPlainText, forumTopicJsonLd } from "@/lib/seo/jsonld"
import { isDeletedAuthorUsername } from "@/lib/content/deleted-author"
import { getTopicPage, listTopics, plainExcerpt, type ForumAuthor } from "@/lib/services/forum"
import { parsePage } from "@/lib/validation/forum"
import { formatCount } from "@/lib/ui/campsite-format"

const load = cache(getTopicPage)

const place =
  "inline-flex min-h-11 items-center gap-2 rounded-full bg-card px-4 text-[0.9375rem] font-semibold outline-none transition-[background-color,scale] duration-150 ease-out-strong hover:bg-accent active:scale-[0.97] focus-visible:ring-3 focus-visible:ring-ring/60"

export async function generateMetadata({ params, searchParams }: PageProps<"/forum/[kategori]/[konu]">): Promise<Metadata> {
  const { kategori, konu } = await params
  const data = await load(kategori, konu, parsePage((await searchParams).sayfa))
  if (!data) return { title: "Konu bulunamadı", robots: { index: false, follow: false } }
  const t = data.topic
  const base = `/forum/${t.categorySlug}/${t.slug}`
  const page = data.page
  const photo = data.firstPost?.photos[0]
  const excerpt = data.firstPost ? plainExcerpt(data.firstPost.body, 155) : ""
  return forumMetadata({
    title: page > 1 ? `${t.title} (sayfa ${page})` : t.title,
    description: excerpt || `${t.categoryName} kategorisinde forum konusu.`,
    path: page > 1 ? `${base}?sayfa=${page}` : base,
    article: { publishedTime: t.createdAt, modifiedTime: t.lastPostAt, section: t.categoryName },
    image: photo ? { url: photo.largeUrl, width: photo.width, height: photo.height, alt: t.title } : undefined,
  })
}

export default function ForumTopicPage({ params, searchParams }: PageProps<"/forum/[kategori]/[konu]">) {
  return (
    <ForumFrame>
      <Suspense fallback={<ForumSkeleton />}>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </ForumFrame>
  )
}

const authorRef = (a: ForumAuthor) => ({ name: a.displayName || a.username, path: isDeletedAuthorUsername(a.username) ? null : `/u/${a.username}` })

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
  const { topic, posts, firstPost, pageSize, totalPosts } = data
  const pages = Math.max(1, Math.ceil(totalPosts / Math.max(1, pageSize)))
  const base = `/forum/${topic.categorySlug}/${topic.slug}`
  const pagePostIds = posts.map((p) => p.id)
  const topicLite = { id: topic.id, locked: topic.locked, title: topic.title }

  return (
    <ReplyProvider>
      <JsonLd
        data={[
          forumTopicJsonLd({
            title: topic.title,
            path: base,
            categoryName: topic.categoryName,
            author: authorRef(topic.author),
            text: forumPlainText(firstPost?.body ?? topic.title),
            images: firstPost?.photos.map((p) => p.largeUrl),
            publishedAt: topic.createdAt,
            modifiedAt: firstPost?.editedAt ?? null,
            replyCount: topic.replyCount,
            likeCount: firstPost?.likeCount ?? 0,
            comments: posts
              .filter((p) => !p.isFirstPost)
              .map((p) => ({ id: p.id, text: forumPlainText(p.body), author: authorRef(p.author), publishedAt: p.createdAt, likeCount: p.likeCount, images: p.photos.map((x) => x.largeUrl) })),
          }),
          breadcrumbJsonLd([
            { name: "Campinly", path: "/" },
            { name: "Forum", path: "/forum" },
            { name: topic.categoryName, path: `/forum/${topic.categorySlug}` },
            { name: topic.title, path: base },
          ]),
        ]}
      />
      <ForumBanner
        crumbs={<ForumCrumbs items={[{ label: "Forum", href: "/forum" }, { label: topic.categoryName, href: `/forum/${topic.categorySlug}` }, { label: topic.title }]} />}
        title={<h1 className="max-w-[26ch] font-display text-title font-bold text-balance break-words">{topic.title}</h1>}
      >
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.9375rem] text-muted-foreground">
          {topic.pinned ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
              <Pin aria-hidden="true" className="size-4" />
              Sabitlenmiş
            </span>
          ) : null}
          {topic.locked ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
              <Lock aria-hidden="true" className="size-4" />
              Kilitli
            </span>
          ) : null}
          <span>
            {topic.author.displayName || topic.author.username} açtı, <RelativeTime iso={topic.createdAt} />
          </span>
          <span className="tabular-nums">{formatCount(topic.replyCount)} yanıt</span>
        </p>
        {topic.campsite ? (
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href={`/kamp/${topic.campsite.slug}`} className={place}>
              <MapPin aria-hidden="true" className="size-4 text-primary" />
              {topic.campsite.name}
            </Link>
            <Link href={`/kamp-alanlari/${topic.campsite.province.slug}`} className={place}>
              {topic.campsite.province.name} kamp alanları
            </Link>
          </div>
        ) : null}
        <Suspense fallback={null}>
          <TopicToolbar topicId={topic.id} pinned={topic.pinned} locked={topic.locked} postIds={pagePostIds} />
        </Suspense>
      </ForumBanner>

      <section aria-labelledby="iletiler-baslik" className="mt-4">
        <h2 id="iletiler-baslik" tabIndex={-1} className="sr-only">
          İletiler
        </h2>
        <ol className="flex flex-col gap-3">
          {posts.map((p) => (
            <PostCard key={p.id} post={p} topic={topicLite} pagePostIds={pagePostIds} path={base} opUsername={topic.author.username} />
          ))}
        </ol>
      </section>

      <ForumPagination base={base} page={data.page} pages={pages} />

      <div className="mt-6 sm:pl-14">
        <Suspense fallback={<Skeleton className="h-64 rounded-2xl bg-card" />}>
          <ReplyArea topicId={topic.id} locked={topic.locked} base={base} totalPosts={totalPosts} />
        </Suspense>
      </div>

      <Suspense fallback={null}>
        <MoreTopics categorySlug={topic.categorySlug} categoryName={topic.categoryName} currentId={topic.id} />
      </Suspense>
    </ReplyProvider>
  )
}

/** Aynı kategoriden birkaç konu: okuyucuya devam yolu, arama motoruna iç bağlantı. */
async function MoreTopics({ categorySlug, categoryName, currentId }: { categorySlug: string; categoryName: string; currentId: string }) {
  const { items } = await listTopics(categorySlug, 1)
  const others = items.filter((t) => t.id !== currentId).slice(0, 4)
  if (others.length === 0) return null
  return (
    <section aria-labelledby="diger-konular-baslik" className="mt-12">
      <h2 id="diger-konular-baslik" className="mb-4 font-display text-[1.5rem] leading-tight font-semibold">
        {categoryName} kategorisinden
      </h2>
      <TopicList items={others} />
    </section>
  )
}
