import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { Suspense } from "react"
import { connection } from "next/server"
import { BadgeCheck, Clock, Lock } from "lucide-react"

import { auth } from "@/auth"
import { CampsiteClaimForm } from "@/components/campsite/claim-form"
import { Skeleton } from "@/components/ui/skeleton"
import { buttonVariants } from "@/components/ui/button"
import { can } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { prisma } from "@/lib/db"
import { SUPPORT_EMAIL } from "@/lib/contact"
import { getClaimContext } from "@/lib/services/campsite-claim"
import { campTitle } from "@/lib/ui/display-name"

export const metadata: Metadata = { title: "Burası benim işletmem", robots: { index: false } }

const dayFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric" })

function StatePanel({ icon: Icon, title, children }: { icon: typeof Clock; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-secondary/60 p-5">
      <p className="flex items-center gap-2 font-display text-lg font-semibold">
        <Icon className="size-5 shrink-0 text-primary" aria-hidden="true" />
        {title}
      </p>
      <div className="mt-1.5 max-w-[56ch] text-muted-foreground">{children}</div>
    </div>
  )
}

async function Content({ params }: { params: PageProps<"/kamp/[slug]/isletme">["params"] }) {
  await connection()
  const { slug } = await params
  const camp = await prisma.campsite.findFirst({
    where: { slug, status: "PUBLISHED" },
    include: { district: { select: { name: true } }, province: { select: { name: true } } },
  })
  if (!camp) notFound()

  const user = toAuthzUser((await auth())?.user)
  if (!user) redirect(`/giris?callbackUrl=${encodeURIComponent(`/kamp/${camp.slug}/isletme`)}`)

  const { title } = campTitle(camp)
  const ctx = await getClaimContext(camp.slug, user.id)
  if (!ctx) notFound()
  const allowed = can(user, "campsite.suggest")

  const showIntro = !ctx.ownedByViewer && !ctx.hasOwner && allowed
  let body: React.ReactNode
  if (ctx.ownedByViewer) {
    body = (
      <StatePanel icon={BadgeCheck} title="Bu kamp senin">
        <p>Bu kampın işletmecisi olarak doğrulandın. Bilgiyi güncellediğinde değişiklikler beklemeden kamp sayfasında yayına girer.</p>
        <Link href={`/kamp/${camp.slug}/bilgi`} className={buttonVariants({ size: "lg", className: "mt-4" })}>
          Bilgiyi güncelle
        </Link>
      </StatePanel>
    )
  } else if (ctx.hasOwner) {
    body = (
      <StatePanel icon={Lock} title="Bu kamp için doğrulanmış bir işletmeci var">
        <p>
          Bu alanın başvurusu kapalı. Bir hata olduğunu düşünüyorsan{" "}
          <a className="prose-link" href={`mailto:${SUPPORT_EMAIL}`}>
            {SUPPORT_EMAIL}
          </a>{" "}
          adresine yaz; kamp adını eklemeyi unutma.
        </p>
      </StatePanel>
    )
  } else if (!allowed) {
    body = (
      <StatePanel icon={Lock} title="Şu an başvuramıyorsun">
        <p>Başvurmak için e-postanı doğrulamış, güncel onaylarını vermiş ve hesabının askıda olmaması gerekiyor.</p>
      </StatePanel>
    )
  } else {
    const p = ctx.pendingClaim
    body = (
      <>
        {p ? (
          <p role="status" className="mb-6 flex items-start gap-2.5 rounded-lg bg-secondary/60 px-4 py-3 text-[0.9375rem]">
            <Clock className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
            <span>
              <strong className="font-semibold">Başvurun inceleniyor.</strong> {dayFmt.format(new Date(p.createdAt))} tarihinde gönderdin. Bilgilerini değiştirip yeniden gönderirsen eskisinin yerine geçer.
            </span>
          </p>
        ) : null}
        <CampsiteClaimForm slug={camp.slug} updating={Boolean(p)} initial={p ? { contactName: p.contactName, role: p.role, phone: p.phone, note: p.note ?? "" } : undefined} />
      </>
    )
  }

  return (
    <>
      <Link href={`/kamp/${camp.slug}`} className="prose-link inline-flex min-h-11 items-center">
        ← {title}
      </Link>
      <h1 className="mt-2 text-title font-bold text-primary">Burası benim işletmem</h1>
      {showIntro ? (
        <>
          <p className="mt-2 max-w-[56ch] text-muted-foreground">
            {title} kampının işletmecisiysen başvur. Bir moderatör seni arayarak ya da işletmenin kayıtlı bilgilerinden bakarak doğrular. Onaylanınca bu kampın bilgilerini beklemeden kendin güncellersin ve sayfada “Doğrulanmış işletme” işareti görünür.
          </p>
          <p className="mt-2 max-w-[56ch] text-sm text-muted-foreground">Telefon numaran yalnızca doğrulama için kullanılır; kamp sayfasında ve herkese açık hiçbir yerde görünmez.</p>
          </>
      ) : null}
      <div className="mt-8">{body}</div>
    </>
  )
}

export default function CampsiteClaimPage({ params }: PageProps<"/kamp/[slug]/isletme">) {
  return (
    <div className="px-safe mx-auto w-full max-w-2xl flex-1 py-6 md:py-10">
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <Content params={params} />
      </Suspense>
    </div>
  )
}
