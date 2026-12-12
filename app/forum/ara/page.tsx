import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"

import { ForumCrumbs } from "@/components/forum/crumbs"
import { ForumEmpty } from "@/components/forum/empty"
import { ForumBanner } from "@/components/forum/page-banner"
import { ForumPagination } from "@/components/forum/pagination"
import { ForumFrame } from "@/components/forum/shell/forum-frame"
import { ForumSearchForm } from "@/components/forum/shell/search-form"
import { ForumSkeleton } from "@/components/forum/skeleton"
import { TopicList } from "@/components/forum/topic-list"
import { buttonVariants } from "@/components/ui/button"
import { enforceRateLimit, getClientIp } from "@/lib/rate-limit"
import { searchTopics } from "@/lib/services/forum"
import { formatCount } from "@/lib/ui/campsite-format"
import { parseForumQuery, parsePage } from "@/lib/validation/forum"

export const metadata: Metadata = { title: "Forumda ara", robots: { index: false, follow: true } }

export default function ForumSearchPage({ searchParams }: PageProps<"/forum/ara">) {
  return (
    <ForumFrame>
      <Suspense fallback={<ForumSkeleton />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </ForumFrame>
  )
}

async function Content({ searchParams }: { searchParams: PageProps<"/forum/ara">["searchParams"] }) {
  const sp = await searchParams
  const q = parseForumQuery(sp.q)
  const ip = q ? await getClientIp() : "unknown"
  const limit = !q ? null : ip === "unknown" ? await enforceRateLimit("forum:search:global", "all") : await enforceRateLimit("forum:search:ip", ip)
  const blocked = limit && !limit.ok ? limit.message : null
  const result = q && !blocked ? await searchTopics(q, parsePage(sp.sayfa)) : null
  const pages = result ? Math.max(1, Math.ceil(result.total / Math.max(1, result.pageSize))) : 1

  return (
    <>
      <ForumBanner crumbs={<ForumCrumbs items={[{ label: "Forum", href: "/forum" }, { label: "Ara" }]} />} title={<h1 className="font-display text-title font-bold">Forumda ara</h1>}>
        {/* key: yeni aramada alan adres çubuğuyla eşleşsin */}
        <ForumSearchForm key={q} id="forum-arama" defaultValue={q} className="mt-4 max-w-xl" inputClassName="h-12 bg-card placeholder:text-muted-foreground" />
      </ForumBanner>

      <section aria-labelledby="sonuc-baslik" className="mt-6">
        <h2 id="sonuc-baslik" aria-live="polite" className="mb-4 font-display text-[1.375rem] leading-tight font-semibold break-words">
          {blocked ? "Biraz yavaşlayalım" : result ? (result.total > 0 ? `“${q}” için ${formatCount(result.total)} konu` : `“${q}” için konu bulunamadı`) : "Ne arıyorsun?"}
        </h2>
        {blocked ? (
          <p role="alert" className="max-w-[56ch]">
            {blocked}
          </p>
        ) : !result ? (
          <p className="max-w-[56ch] text-muted-foreground">En az iki harf yaz: bir yer, bir ekipman ya da bir soru. Başlıklarda ve iletilerde aranır.</p>
        ) : result.items.length === 0 ? (
          <ForumEmpty title="Bunu henüz kimse konuşmamış">
            Daha kısa bir sözcükle dene ya da konuyu sen aç.
            <div className="mt-4">
              <Link href="/forum/yeni" className={buttonVariants({ size: "lg" })}>
                Konu aç
              </Link>
            </div>
          </ForumEmpty>
        ) : (
          <TopicList items={result.items} showCategory />
        )}
      </section>
      {result ? <ForumPagination base={`/forum/ara?q=${encodeURIComponent(q)}`} page={result.page} pages={pages} /> : null}
    </>
  )
}
