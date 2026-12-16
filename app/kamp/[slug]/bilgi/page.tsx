import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { Suspense } from "react"
import { connection } from "next/server"

import { auth } from "@/auth"
import { CampsiteInfoForm } from "@/components/campsite/info-form"
import { triValue } from "@/components/suggest/tri-value"
import { Skeleton } from "@/components/ui/skeleton"
import { can } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { prisma } from "@/lib/db"
import { isCampsiteOwner } from "@/lib/services/campsite-claim"
import { hasPendingEdit } from "@/lib/services/campsite-edit"
import { campTitle } from "@/lib/ui/display-name"

export const metadata: Metadata = { title: "Kamp bilgisini tamamla", robots: { index: false } }

async function Content({ params }: { params: PageProps<"/kamp/[slug]/bilgi">["params"] }) {
  await connection()
  const { slug } = await params
  const camp = await prisma.campsite.findFirst({
    where: { slug, status: "PUBLISHED" },
    include: { district: { select: { name: true } }, province: { select: { name: true } } },
  })
  if (!camp) notFound()

  const user = toAuthzUser((await auth())?.user)
  if (!user) redirect(`/giris?callbackUrl=${encodeURIComponent(`/kamp/${camp.slug}/bilgi`)}`)

  const { title, unnamed } = campTitle(camp)
  const allowed = can(user, "campsite.suggest")
  const pending = allowed && (await hasPendingEdit(camp.id, user.id))
  const owner = allowed && await isCampsiteOwner(camp.slug, user.id)

  return (
    <>
      <Link href={`/kamp/${camp.slug}`} className="prose-link inline-flex min-h-11 items-center">
        ← {title}
      </Link>
      <h1 className="mt-2 text-title font-bold text-primary">{owner ? "Kampının bilgisini güncelle" : "Bilgiyi tamamla"}</h1>
      <p className="mt-2 max-w-[56ch] text-muted-foreground">
        {owner
          ? `${title} kampının işletmecisi olarak onaylandın. Burada yaptığın değişiklikler moderasyon beklemeden hemen yayına girer.`
          : `${title} hakkında bildiklerini işaretle. Emin olmadığını “Bilmiyorum” bırak; tek bir cevap bile işe yarar.`}
      </p>
      {pending ? (
        <p role="status" className="mt-4 rounded-lg bg-secondary/60 px-4 py-3 text-[0.9375rem]">
          Bu alan için onay bekleyen bir gönderimin var. Yeniden gönderirsen eskisinin yerine geçer; önceki cevaplarını da tekrar işaretle.
        </p>
      ) : null}
      <div className="mt-8">
        {allowed ? (
          <CampsiteInfoForm
            slug={camp.slug}
            owner={owner}
            current={{
              hasWater: triValue(camp.hasWater),
              hasElectricity: triValue(camp.hasElectricity),
              hasShower: triValue(camp.hasShower),
              hasToilet: triValue(camp.hasToilet),
              petsAllowed: triValue(camp.petsAllowed),
              tentsAllowed: triValue(camp.tentsAllowed),
              caravansAllowed: triValue(camp.caravansAllowed),
              fee: camp.fee,
              feeNote: camp.feeNote ?? "",
              name: unnamed ? "" : camp.name,
              phone: camp.phone ?? "",
              website: camp.website ?? "",
              openingHours: camp.openingHours ?? "",
            }}
          />
        ) : (
          <div className="rounded-xl bg-secondary/60 p-5">
            <p className="font-display text-lg font-semibold">Şu an bilgi ekleyemiyorsun</p>
            <p className="mt-1 text-muted-foreground">Bilgi eklemek için e-postanı doğrulamış, güncel onaylarını vermiş ve hesabının askıda olmaması gerekiyor.</p>
          </div>
        )}
      </div>
    </>
  )
}

export default function CampsiteInfoPage({ params }: PageProps<"/kamp/[slug]/bilgi">) {
  return (
    <div className="px-safe mx-auto w-full max-w-2xl flex-1 py-6 md:py-10">
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <Content params={params} />
      </Suspense>
    </div>
  )
}
