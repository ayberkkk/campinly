import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { cache, Suspense } from "react"
import { SquarePen } from "lucide-react"

import { CategoryTile } from "@/components/forum/category-tile"
import { ForumCrumbs } from "@/components/forum/crumbs"
import { ForumEmpty } from "@/components/forum/empty"
import { ForumBanner } from "@/components/forum/page-banner"
import { ForumPagination } from "@/components/forum/pagination"
import { ForumFrame } from "@/components/forum/shell/forum-frame"
import { ForumSkeleton } from "@/components/forum/skeleton"
import { TopicList } from "@/components/forum/topic-list"
import { JsonLd } from "@/components/seo/json-ld"
import { buttonVariants } from "@/components/ui/button"
import { forumMetadata } from "@/lib/seo/forum-metadata"
import { breadcrumbJsonLd } from "@/lib/seo/jsonld"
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
  const { page, total } = await loadTopics(cat.slug, parsePage((await searchParams).sayfa))
  const path = page > 1 ? `/forum/${cat.slug}?sayfa=${page}` : `/forum/${cat.slug}`
  return forumMetadata({
    title: page > 1 ? `${cat.name} (sayfa ${page})` : cat.name,
    description: `${cat.description || `${cat.name} üzerine konuşmalar.`} Campinly Forum'da ${formatCount(total)} konu: kampçıların soruları, yanıtları ve deneyimleri.`,
    path,
    // Boş kategori arama sonucunda değer taşımaz; bağlantılar yine izlenir
    noindex: total === 0,
  })
}

export default function ForumCategoryPage({ params, searchParams }: PageProps<"/forum/[kategori]">) {
  return (
    <ForumFrame>
      <Suspense fallback={<ForumSkeleton />}>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </ForumFrame>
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
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "Campinly", path: "/" }, { name: "Forum", path: "/forum" }, { name: cat.name, path: base }])} />
      <ForumBanner
        crumbs={<ForumCrumbs items={[{ label: "Forum", href: "/forum" }, { label: cat.name }]} />}
        title={
          <div className="flex items-center gap-4">
            <CategoryTile slug={cat.slug} className="size-12 rounded-xl sm:size-14" />
            <h1 className="font-display text-title font-bold text-balance">{cat.name}</h1>
          </div>
        }
      >
        <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            {cat.description ? <p className="max-w-[52ch] text-lg text-pretty">{cat.description}</p> : null}
            <p className="mt-1 text-sm text-muted-foreground">
              <span className="tabular-nums">{formatCount(result.total)}</span> konu
              {pages > 1 ? `, sayfa ${result.page} / ${pages}` : ""}
            </p>
          </div>
          <Link href={`/forum/yeni?kategori=${cat.slug}`} className={buttonVariants({ variant: "ember", size: "lg", className: "self-start rounded-full" })}>
            <SquarePen aria-hidden="true" />
            Konu aç
          </Link>
        </div>
      </ForumBanner>

      <section aria-labelledby="konular-baslik" className="mt-4">
        <h2 id="konular-baslik" className="sr-only">
          Konular
        </h2>
        {result.items.length === 0 ? (
          <ForumEmpty title="Bu kategoride henüz konu yok">İlk konuyu sen aç; sorunu ya da deneyimini yaz.</ForumEmpty>
        ) : (
          <TopicList items={result.items} />
        )}
      </section>
      <ForumPagination base={base} page={result.page} pages={pages} />
    </>
  )
}
