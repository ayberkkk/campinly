import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { connection } from "next/server"
import { CheckCheck } from "lucide-react"

import { auth } from "@/auth"
import { ForumPagination } from "@/components/forum/pagination"
import { NotificationList } from "@/components/notifications/notification-list"
import { buttonVariants } from "@/components/ui/button"
import { EmptyNote } from "@/components/ui/empty-note"
import { SubmitButton } from "@/components/auth/form-parts"
import { markAllReadAction } from "@/lib/actions/notifications"
import { listNotifications } from "@/lib/services/notifications"

export const metadata: Metadata = { title: "Bildirimler", robots: { index: false } }

function parsePage(v: string | string[] | undefined): number {
  const n = Number.parseInt(Array.isArray(v) ? (v[0] ?? "") : (v ?? ""), 10)
  return Number.isFinite(n) && n >= 1 ? n : 1
}

async function Content({ searchParams }: { searchParams: Promise<{ [k: string]: string | string[] | undefined }> }) {
  // Kişiye özel: istek zamanında çözülür, önbelleğe girmez
  await connection()
  const user = (await auth())?.user
  if (!user?.id) redirect(`/giris?callbackUrl=${encodeURIComponent("/bildirimler")}`)
  const page = parsePage((await searchParams).sayfa)
  const result = await listNotifications(user.id, page)

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-muted-foreground" aria-live="polite">
          {result.unread > 0 ? `${result.unread} okunmamış bildirimin var.` : result.total > 0 ? "Hepsini okudun." : null}
        </p>
        {result.unread > 0 ? (
          <form action={markAllReadAction}>
            <SubmitButton variant="outline" pendingLabel="İşaretleniyor…" className="w-auto">
              <CheckCheck aria-hidden="true" data-icon="inline-start" />
              Tümünü okundu say
            </SubmitButton>
          </form>
        ) : null}
      </div>

      <div className="mt-4">
        {result.items.length === 0 ? (
          <EmptyNote
            title="Henüz bildirimin yok"
            action={
              <Link href="/forum" className={buttonVariants({ size: "lg" })}>
                Foruma göz at
              </Link>
            }
          >
            Takip ettiğin bir konuya, iletine ya da yorumuna yanıt yazıldığında burada görürsün.
          </EmptyNote>
        ) : (
          <NotificationList items={result.items} />
        )}
      </div>
      <ForumPagination base="/bildirimler" page={result.page} pages={result.pageCount} />
    </>
  )
}

export default function NotificationsPage({ searchParams }: { searchParams: Promise<{ [k: string]: string | string[] | undefined }> }) {
  return (
    <div className="px-safe mx-auto w-full max-w-6xl py-6 md:py-10">
      <div className="max-w-3xl">
        <h1 className="text-title font-bold text-primary">Bildirimler</h1>
        <div className="mt-4">
          <Suspense fallback={<div className="h-48 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
            <Content searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </div>
  )
}
