import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { Suspense } from "react"

import { auth } from "@/auth"
import { ForumCrumbs } from "@/components/forum/crumbs"
import { NewTopicForm } from "@/components/forum/new-topic-form"
import { Skeleton } from "@/components/ui/skeleton"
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
      <ForumCrumbs items={[{ label: "Forum", href: "/forum" }, { label: "Yeni konu" }]} />
      <h1 className="mt-2 text-title font-bold text-primary">Yeni konu aç</h1>
      <p className="mt-2 max-w-[56ch] text-muted-foreground">Sorunu ya da deneyimini diğer kampçılarla paylaş. Başlığı açık yaz; ayrıntıyı ilk iletide anlat.</p>
      <div className="mt-8">
        {allowed ? (
          categories.length > 0 ? (
            <NewTopicForm categories={categories.map((c) => ({ slug: c.slug, name: c.name }))} defaultCategory={defaultCategory} campsite={campsite ? { slug: campsite.slug, name: campsite.name } : null} />
          ) : (
            <div className="rounded-xl border border-dashed p-5">
              <p className="font-display text-lg font-semibold">Forum henüz hazır değil</p>
              <p className="mt-1 text-muted-foreground">Konu açabileceğin kategori bulunamadı.</p>
            </div>
          )
        ) : (
          <div className="rounded-xl border border-dashed p-5">
            <p className="font-display text-lg font-semibold">Şu an konu açamıyorsun</p>
            <p className="mt-1 text-muted-foreground">Konu açmak için e-postanı doğrulamış, güncel onaylarını vermiş ve hesabının askıda olmaması gerekiyor.</p>
            <Link href="/forum" className="prose-link mt-2 inline-flex min-h-11 items-center">
              Foruma dön
            </Link>
          </div>
        )}
      </div>
    </>
  )
}

export default function NewTopicPage({ searchParams }: PageProps<"/forum/yeni">) {
  return (
    <div className="px-safe mx-auto w-full max-w-6xl flex-1 py-6 md:py-10">
      <div className="max-w-2xl">
        <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
          <Content searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  )
}
