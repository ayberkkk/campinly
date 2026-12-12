import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"

import { ForumEmpty } from "@/components/forum/empty"
import { RelativeTime } from "@/components/forum/relative-time"
import { ForumSkeleton } from "@/components/forum/skeleton"
import { TopicList } from "@/components/forum/topic-list"
import { buttonVariants } from "@/components/ui/button"
import { listCategories, listLatestTopics } from "@/lib/services/forum"
import { formatCount } from "@/lib/ui/campsite-format"

export const metadata: Metadata = {
  title: "Forum",
  description: "Kamp ve karavan meraklılarının sohbet ettiği forum: rota, ekipman ve kamp alanı tavsiyeleri.",
  alternates: { canonical: "/forum" },
}

export default function ForumIndexPage() {
  return (
    <Suspense fallback={<ForumSkeleton />}>
      <Content />
    </Suspense>
  )
}

async function Content() {
  const [categories, latest] = await Promise.all([listCategories(), listLatestTopics(10)])
  return (
    <div className="px-safe mx-auto w-full max-w-6xl py-6 md:py-10">
      <div className="max-w-3xl">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-title font-bold text-primary">Forum</h1>
          <p className="mt-1.5 max-w-[52ch] text-muted-foreground">Rota, ekipman ve kamp alanı sorularını diğer kampçılarla konuş.</p>
        </div>
        <Link href="/forum/yeni" className={buttonVariants({ size: "lg", className: "w-full sm:w-auto" })}>
          Yeni konu aç
        </Link>
      </header>

      <section aria-labelledby="kategoriler-baslik" className="mt-8">
        <h2 id="kategoriler-baslik" className="mb-3 font-display text-[1.5rem] leading-tight font-semibold">
          Kategoriler
        </h2>
        {categories.length === 0 ? (
          <ForumEmpty title="Henüz kategori yok">Forum kategorileri hazırlanıyor.</ForumEmpty>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {categories.map((c) => (
              <li key={c.id} className="relative flex min-w-0 flex-col rounded-xl border bg-card p-4 transition-[transform,translate,scale,background-color] duration-150 ease-out-strong hover:bg-accent/40 active:scale-[0.99] active:bg-accent/60">
                <h3 className="font-display text-lg font-semibold">
                  <Link
                    href={`/forum/${c.slug}`}
                    className="outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                  >
                    {c.name}
                  </Link>
                </h3>
                {c.description ? <p className="mt-1 text-[0.9375rem] text-muted-foreground">{c.description}</p> : null}
                <p className="mt-3 text-sm text-muted-foreground">
                  <span className="font-semibold text-foreground tabular-nums">{formatCount(c.topicCount)}</span> konu
                </p>
                {c.lastTopic ? (
                  <p className="mt-1 flex min-w-0 items-baseline gap-x-1.5 text-sm text-muted-foreground">
                    <span className="shrink-0">Son:</span>
                    <span className="min-w-0 truncate text-foreground">{c.lastTopic.title}</span>
                    <span className="shrink-0">
                      · <RelativeTime iso={c.lastTopic.lastPostAt} />
                    </span>
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="son-konular-baslik" className="mt-10">
        <h2 id="son-konular-baslik" className="mb-3 font-display text-[1.5rem] leading-tight font-semibold">
          Son konular
        </h2>
        {latest.length === 0 ? (
          <ForumEmpty title="Henüz konu yok">
            İlk konuyu sen aç: bir rota sor, bir ekipman öner ya da gittiğin bir alanı anlat.
            <div className="mt-4">
              <Link href="/forum/yeni" className={buttonVariants({ size: "lg" })}>
                İlk konuyu aç
              </Link>
            </div>
          </ForumEmpty>
        ) : (
          <TopicList items={latest} showCategory />
        )}
      </section>
      </div>
    </div>
  )
}
