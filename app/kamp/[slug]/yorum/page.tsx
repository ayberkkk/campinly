import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { Suspense } from "react"
import { connection } from "next/server"

import { auth } from "@/auth"
import { DeleteReviewForm, ReviewForm } from "@/components/campsite/review-form"
import { Skeleton } from "@/components/ui/skeleton"
import { can } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { prisma } from "@/lib/db"
import { getOwnReview } from "@/lib/services/reviews"
import { campTitle } from "@/lib/ui/display-name"

export const metadata: Metadata = { title: "Yorum yaz", robots: { index: false } }

async function Content({ params, searchParams }: PageProps<"/kamp/[slug]/yorum">) {
  await connection()
  const { slug } = await params
  const camp = await prisma.campsite.findFirst({
    where: { slug, status: "PUBLISHED" },
    select: { id: true, slug: true, name: true, kind: true, district: { select: { name: true } }, province: { select: { name: true } } },
  })
  if (!camp) notFound()

  const session = await auth()
  const user = toAuthzUser(session?.user)
  if (!user) redirect(`/giris?callbackUrl=${encodeURIComponent(`/kamp/${camp.slug}/yorum`)}`)

  const title = campTitle(camp).title
  const allowed = can(user, "review.create")
  const own = allowed ? await getOwnReview(camp.id, user.id) : null

  return (
    <>
      <Link href={`/kamp/${camp.slug}`} className="prose-link inline-flex min-h-11 items-center">
        ← {title}
      </Link>
      <h1 className="mt-2 text-title font-bold text-primary">{own ? "Yorumunu düzenle" : "Yorum yaz"}</h1>
      <p className="mt-2 max-w-[56ch] text-muted-foreground">
        {own ? `${title} için yazdığın yorumu güncelle.` : `${title} hakkında gördüklerini ve yaşadıklarını diğer kampçılarla paylaş. Her alan için tek yorum yazabilirsin; sonradan düzenleyebilirsin.`}
      </p>
      <div className="mt-8">
        {allowed ? (
          <>
            <ReviewForm slug={camp.slug} own={own} initial={await searchParams} />
            {own ? (
              <div className="mt-8">
                <DeleteReviewForm slug={camp.slug} />
              </div>
            ) : null}
          </>
        ) : (
          <div className="rounded-xl border border-dashed p-5">
            <p className="font-display text-lg font-semibold">Şu an yorum yazamıyorsun</p>
            <p className="mt-1 text-muted-foreground">Yorum yazmak için e-postanı doğrulamış, güncel onaylarını vermiş ve hesabının askıda olmaması gerekiyor.</p>
          </div>
        )}
      </div>
    </>
  )
}

export default function ReviewPage({ params, searchParams }: PageProps<"/kamp/[slug]/yorum">) {
  return (
    <div className="px-safe mx-auto w-full max-w-2xl flex-1 py-6 md:py-10">
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
