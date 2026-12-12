import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { Suspense } from "react"

import { auth } from "@/auth"
import { ForumCrumbs } from "@/components/forum/crumbs"
import { NewTopicForm } from "@/components/forum/new-topic-form"
import { ForumBanner } from "@/components/forum/page-banner"
import { ForumFrame } from "@/components/forum/shell/forum-frame"
import { ForumSkeleton } from "@/components/forum/skeleton"
import { can } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { findPublishedCampsiteBySlug, listCategories } from "@/lib/services/forum"

export const metadata: Metadata = { title: "Yeni konu aç", robots: { index: false } }

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

async function Content({ searchParams }: { searchParams: PageProps<"/forum/yeni">["searchParams"] }) {
  await connection()
  const sp = await searchParams
  const kategori = first(sp.kategori)?.slice(0, 80)
  const kamp = first(sp.kamp)?.slice(0, 120)

  const user = toAuthzUser((await auth())?.user)
  if (!user) {
    const qs = new URLSearchParams()
    if (kategori) qs.set("kategori", kategori)
    if (kamp) qs.set("kamp", kamp)
    const back = qs.size ? `/forum/yeni?${qs}` : "/forum/yeni"
    redirect(`/giris?callbackUrl=${encodeURIComponent(back)}`)
  }

  const allowed = can(user, "forum.topic.create")
  const [categories, campsite] = await Promise.all([listCategories(), allowed && kamp ? findPublishedCampsiteBySlug(kamp) : Promise.resolve(null)])
  const defaultCategory = categories.some((c) => c.slug === kategori) ? kategori : undefined

  return (
    <>
      <ForumBanner crumbs={<ForumCrumbs items={[{ label: "Forum", href: "/forum" }, { label: "Yeni konu" }]} />} title={<h1 className="font-display text-title font-bold">Yeni konu aç</h1>}>
        <p className="mt-3 max-w-[56ch] text-lg text-pretty">Sorunu ya da deneyimini diğer kampçılarla paylaş. Başlığı açık yaz; ayrıntıyı ilk iletide anlat.</p>
      </ForumBanner>
      <div className="mt-4 rounded-2xl bg-card p-5 sm:p-8">
        <div className="max-w-2xl">
        {allowed ? (
          categories.length > 0 ? (
            <NewTopicForm categories={categories.map((c) => ({ slug: c.slug, name: c.name }))} defaultCategory={defaultCategory} campsite={campsite ? { slug: campsite.slug, name: campsite.name } : null} />
          ) : (
            <div>
              <p className="font-display text-lg font-semibold">Forum henüz hazır değil</p>
              <p className="mt-1 text-muted-foreground">Konu açabileceğin kategori bulunamadı.</p>
            </div>
          )
        ) : (
          <div>
            <p className="font-display text-lg font-semibold">Şu an konu açamıyorsun</p>
            <p className="mt-1 text-muted-foreground">Konu açmak için e-postanı doğrulamış, güncel onaylarını vermiş ve hesabının askıda olmaması gerekiyor.</p>
            <Link href="/forum" className="prose-link mt-2 inline-flex min-h-11 items-center">
              Foruma dön
            </Link>
          </div>
        )}
        </div>
      </div>
    </>
  )
}

export default function NewTopicPage({ searchParams }: PageProps<"/forum/yeni">) {
  return (
    <ForumFrame>
      <Suspense fallback={<ForumSkeleton />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </ForumFrame>
  )
}
