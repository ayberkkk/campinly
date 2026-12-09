import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { cache, Suspense } from "react"

import { ForumCrumbs } from "@/components/forum/crumbs"
import { ForumEmpty } from "@/components/forum/empty"
import { ForumPagination } from "@/components/forum/pagination"
import { ForumSkeleton } from "@/components/forum/skeleton"
import { TopicList } from "@/components/forum/topic-list"
import { buttonVariants } from "@/components/ui/button"
import { getCategory, listTopics } from "@/lib/services/forum"
import { parsePage } from "@/lib/validation/forum"
import { formatCount } from "@/lib/ui/campsite-format"

const loadCategory = cache(getCategory)
const loadTopics = cache(listTopics)

export async function generateMetadata({ params, searchParams }: PageProps<"/forum/[kategori]">): Promise<Metadata> {
  const { kategori } = await params
  const cat = await loadCategory(kategori)
  if (!cat) return { title: "Kategori bulunamadı", robots: { index: false, follow: false } }
  // Etkin (sınırlanmış) sayfa: istenen sayfa sondan taşmışsa canonical son sayfaya işaret eder
  const { page } = await loadTopics(cat.slug, parsePage((await searchParams).sayfa))
  const base = `/forum/${cat.slug}`
  return {
    title: page > 1 ? `${cat.name} (sayfa ${page})` : cat.name,
    description: cat.description || `${cat.name} kategorisindeki forum konuları.`,
    alternates: { canonical: page > 1 ? `${base}?sayfa=${page}` : base },
  }
}

export default function ForumCategoryPage({ params, searchParams }: PageProps<"/forum/[kategori]">) {
  return (
    <Suspense fallback={<ForumSkeleton />}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  )
}

async function Content({ params, searchParams }: { params: PageProps<"/forum/[kategori]">["params"]; searchParams: PageProps<"/forum/[kategori]">["searchParams"] }) {
  const { kategori } = await params
  const page = parsePage((await searchParams).sayfa)
  const cat = await loadCategory(kategori)
  if (!cat) notFound()
  const result = await loadTopics(cat.slug, page)
  const pages = Math.max(1, Math.ceil(result.total / Math.max(1, result.pageSize)))
  const base = `/forum/${cat.slug}`

  return (
    <div className="px-safe mx-auto w-full max-w-6xl py-6 md:py-10">
      <div className="max-w-3xl">
      <ForumCrumbs items={[{ label: "Forum", href: "/forum" }, { label: cat.name }]} />
      <header className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-title font-bold text-primary">{cat.name}</h1>
          {cat.description ? <p className="mt-1.5 max-w-[52ch] text-muted-foreground">{cat.description}</p> : null}
          <p className="mt-1.5 text-sm text-muted-foreground" aria-live="polite">
            <span className="font-semibold text-foreground tabular-nums">{formatCount(result.total)}</span> konu
            {pages > 1 ? ` · sayfa ${result.page} / ${pages}` : ""}
          </p>
        </div>
        <Link href={`/forum/yeni?kategori=${cat.slug}`} className={buttonVariants({ size: "lg", className: "w-full sm:w-auto" })}>
          Yeni konu aç
        </Link>
      </header>

      <div className="mt-6">
        {result.items.length === 0 ? (
          <ForumEmpty title="Bu kategoride henüz konu yok">İlk konuyu sen aç; sorunu ya da deneyimini yaz.</ForumEmpty>
        ) : (
          <TopicList items={result.items} />
        )}
      </div>
      <ForumPagination base={base} page={result.page} pages={pages} />
      </div>
    </div>
  )
}
