import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { Suspense } from "react"
import { connection } from "next/server"

import { auth } from "@/auth"
import { OwnPhotoList, PhotoUploader } from "@/components/campsite/photo-upload"
import { Skeleton } from "@/components/ui/skeleton"
import { can } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { prisma } from "@/lib/db"
import { listOwnPhotos } from "@/lib/services/photos"
import { campTitle } from "@/lib/ui/display-name"

export const metadata: Metadata = { title: "Fotoğraf ekle", robots: { index: false } }

async function Content({ params }: { params: PageProps<"/kamp/[slug]/fotograf">["params"] }) {
  await connection()
  const { slug } = await params
  const camp = await prisma.campsite.findFirst({
    where: { slug, status: "PUBLISHED" },
    select: { id: true, slug: true, name: true, kind: true, district: { select: { name: true } }, province: { select: { name: true } } },
  })
  if (!camp) notFound()

  const user = toAuthzUser((await auth())?.user)
  if (!user) redirect(`/giris?callbackUrl=${encodeURIComponent(`/kamp/${camp.slug}/fotograf`)}`)

  const title = campTitle(camp).title
  const allowed = can(user, "photo.upload")
  const own = allowed ? await listOwnPhotos(camp.id, user.id) : []

  return (
    <>
      <Link href={`/kamp/${camp.slug}`} className="prose-link inline-flex min-h-11 items-center">
        ← {title}
      </Link>
      <h1 className="mt-2 text-title font-bold text-primary">Fotoğraf ekle</h1>
      <p className="mt-2 max-w-[56ch] text-muted-foreground">
        {title} için kendi çektiğin fotoğrafları paylaş. Konum bilgisi (GPS) ve diğer ek veriler yüklerken silinir. Yüzleri net görünen kişilerin fotoğrafını izinsiz ekleme.
      </p>
      <div className="mt-8">
        {allowed ? (
          <>
            <PhotoUploader slug={camp.slug} />
            <OwnPhotoList photos={own} />
          </>
        ) : (
          <div className="rounded-xl border border-dashed p-5">
            <p className="font-display text-lg font-semibold">Şu an fotoğraf ekleyemiyorsun</p>
            <p className="mt-1 text-muted-foreground">Fotoğraf eklemek için e-postanı doğrulamış, güncel onaylarını vermiş ve hesabının askıda olmaması gerekiyor.</p>
          </div>
        )}
      </div>
    </>
  )
}

export default function PhotoPage({ params }: PageProps<"/kamp/[slug]/fotograf">) {
  return (
    <div className="px-safe mx-auto w-full max-w-2xl flex-1 py-6 md:py-10">
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <Content params={params} />
      </Suspense>
    </div>
  )
}
