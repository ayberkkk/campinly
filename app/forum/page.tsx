import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { Suspense } from "react"
import { Map as MapIcon, SquarePen } from "lucide-react"
import { FORUM_KEYWORDS } from "@/lib/seo/keywords"

import { CategoryTile } from "@/components/forum/category-tile"
import { ForumDusk } from "@/components/forum/forum-dusk"
import { ForumEmpty } from "@/components/forum/empty"
import { ForumFrame } from "@/components/forum/shell/forum-frame"
import { ForumSkeleton } from "@/components/forum/skeleton"
import { TopicList } from "@/components/forum/topic-list"
import { buttonVariants } from "@/components/ui/button"
import { forumMetadata } from "@/lib/seo/forum-metadata"
import { listCategories, listLatestTopics, listUnansweredTopics } from "@/lib/services/forum"

export async function generateMetadata(): Promise<Metadata> {
  // Boş liste = okunamadı (kısa kesinti); o zaman noindex verme
  const categories = await listCategories()
  return forumMetadata({
    title: "Kamp ve Karavan Forumu | Campinly",
    description: "Kampçıların forumu: rota ve gezi planı, çadır ve ekipman tavsiyesi, karavan, kamp izni soruları ve kamp arkadaşı arayanlar. Oku, sor, yanıtla.",
    path: "/forum",
    keywords: FORUM_KEYWORDS,
    absolute: true,
    noindex: categories.length > 0 && categories.every((c) => c.topicCount === 0),
  })
}

const sectionTitle = "font-display text-[1.5rem] leading-tight font-semibold"

export default function ForumIndexPage() {
  return (
    <>
      <section aria-labelledby="forum-baslik" className="forum-night relative isolate overflow-hidden">
        <Image src="/foto/gece.jpg" alt="" fill priority sizes="100vw" className="-z-20 object-cover object-[42%_66%] sm:object-[68%_66%]" />
        <ForumDusk />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(to_bottom,var(--forum-ink),transparent_38%),linear-gradient(to_right,rgb(14_36_29/0.88),rgb(14_36_29/0.35)_55%,transparent)]" />
        <div className="px-safe mx-auto flex min-h-[27rem] sm:min-h-[21rem] max-w-[82rem] flex-col justify-end pt-16 pb-9 md:min-h-[26rem] md:pb-14">
          <h1 id="forum-baslik" className="max-w-[13ch] font-display text-[clamp(2.5rem,1.5rem+4.4vw,4.75rem)] leading-[0.98] font-bold tracking-tight text-balance">
            Kamp ve karavan forumu
          </h1>
          <p className="mt-4 max-w-[25ch] text-lg sm:max-w-[40ch] text-pretty text-foreground/90">Rotanı sor, ekipmanını danış, gittiğin yeri anlat. Yanıtı oraya daha önce gitmiş biri yazsın.</p>
          <Link href="/forum/yeni" className={buttonVariants({ variant: "ember", size: "lg", className: "mt-6 self-start rounded-full" })}>
            <SquarePen aria-hidden="true" />
            Konu aç
          </Link>
        </div>
      </section>

      <ForumFrame
        aside={
          <Suspense fallback={null}>
            <Aside />
          </Suspense>
        }
      >
        <Suspense fallback={<ForumSkeleton header={false} />}>
          <Content />
        </Suspense>
      </ForumFrame>
    </>
  )
}

async function Content() {
  const [categories, latest] = await Promise.all([listCategories(), listLatestTopics(12)])
  return (
    <>
      <section aria-labelledby="son-konular-baslik">
        <h2 id="son-konular-baslik" className={`mb-4 ${sectionTitle}`}>
          Son konuşulanlar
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

      {categories.length > 0 ? (
        <section aria-labelledby="kategoriler-baslik" className="mt-10">
          <h2 id="kategoriler-baslik" className={`mb-4 ${sectionTitle}`}>
            Nerede ne konuşuluyor
          </h2>
          <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {categories.map((c) => (
              <li key={c.id} className="relative flex min-w-0 gap-4">
                <CategoryTile slug={c.slug} className="size-12 rounded-xl" />
                <div className="min-w-0">
                  <h3 className="font-display text-lg leading-snug font-semibold">
                    <Link href={`/forum/${c.slug}`} className="rounded-sm underline-offset-4 outline-none after:absolute after:inset-0 after:rounded-xl hover:underline focus-visible:after:ring-3 focus-visible:after:ring-ring/50">
                      {c.name}
                    </Link>
                  </h3>
                  {c.description ? <p className="mt-0.5 text-[0.9375rem] text-pretty text-muted-foreground">{c.description}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  )
}

async function Aside() {
  const waiting = await listUnansweredTopics(4)
  return (
    <div className="grid gap-6 sm:grid-cols-2 xl:sticky xl:top-24 xl:grid-cols-1">
      {waiting.length > 0 ? (
        <section aria-labelledby="yanit-bekleyen-baslik" className="rounded-2xl bg-ember p-5 text-ember-foreground">
          <h2 id="yanit-bekleyen-baslik" className="font-display text-xl leading-tight font-semibold">
            Yanıt bekleyenler
          </h2>
          <p className="mt-1 text-sm">Henüz kimse yazmadı. Biliyorsan ilk yanıt senden olsun.</p>
          <ul className="mt-3 flex flex-col">
            {waiting.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/forum/${t.categorySlug}/${t.slug}`}
                  className="-mx-2 flex min-h-11 items-center rounded-lg px-2 py-2 leading-snug font-semibold underline decoration-ember-foreground/35 underline-offset-4 outline-none transition-[text-decoration-color] duration-150 hover:decoration-current focus-visible:ring-3 focus-visible:ring-ember-foreground/60"
                >
                  {t.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section aria-labelledby="harita-cagri-baslik" className="rounded-2xl bg-card p-5">
        <h2 id="harita-cagri-baslik" className="font-display text-xl leading-tight font-semibold">
          Kamp alanı mı arıyorsun?
        </h2>
        <p className="mt-1.5 text-[0.9375rem] text-muted-foreground">Alanlar, olanaklar ve yorumlar Campinly haritasında.</p>
        <Link href="/harita" className={buttonVariants({ className: "mt-4 rounded-full" })}>
          <MapIcon aria-hidden="true" />
          Haritayı aç
        </Link>
      </section>
    </div>
  )
}
