import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { connection } from "next/server"
import { Clock, CircleCheck, CircleX } from "lucide-react"

import { SuggestForm } from "@/components/suggest/suggest-form"
import { formatDay } from "@/components/forum/format"
import { getLiveAccountUser } from "@/lib/auth/live-user"
import { can } from "@/lib/authz"
import { listOwnSuggestions } from "@/lib/services/suggest"

export const metadata: Metadata = { title: "Kamp alanı öner", robots: { index: false } }

async function MySuggestions({ userId }: { userId: string }) {
  const rows = await listOwnSuggestions(userId)
  return (
    <section aria-labelledby="onerilerim" className="mt-12 border-t pt-8">
      <h2 id="onerilerim" className="font-display text-xl font-semibold">
        Önerilerim
      </h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-muted-foreground">Henüz öneri göndermedin.</p>
      ) : (
        <ul className="mt-4 divide-y overflow-hidden rounded-xl border bg-card">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3.5">
              <div className="min-w-0 flex-1">
                {r.slug ? (
                  <Link href={`/kamp/${r.slug}`} className="font-medium text-primary underline underline-offset-2 break-words">
                    {r.name}
                  </Link>
                ) : (
                  <p className="font-medium break-words">{r.name}</p>
                )}
                <p className="text-sm text-muted-foreground tabular-nums">{formatDay(r.createdAt)}</p>
              </div>
              <span className="inline-flex min-h-6 items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold">
                {r.status === "PUBLISHED" ? <CircleCheck className="size-3.5 text-primary" aria-hidden="true" /> : r.status === "REJECTED" ? <CircleX className="size-3.5 text-destructive" aria-hidden="true" /> : <Clock className="size-3.5" aria-hidden="true" />}
                {r.status === "PUBLISHED" || r.status === "MERGED" ? "Yayında" : r.status === "REJECTED" ? `Reddedildi${r.rejectReasonLabel ? `: ${r.rejectReasonLabel}` : ""}` : r.status === "PENDING" ? "Onay bekliyor" : "Yayında değil"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

async function Content() {
  await connection()
  const live = await getLiveAccountUser()
  if (!live) redirect(`/giris?callbackUrl=${encodeURIComponent("/kamp-oner")}`)
  const allowed = can(live.user, "campsite.suggest")
  return (
    <>
      {allowed ? (
        <SuggestForm />
      ) : (
        <div role="status" className="rounded-xl border bg-card p-5">
          <p className="font-semibold">Kamp önerebilmek için hesabını tamamlaman gerek</p>
          <p className="mt-1 text-muted-foreground">E-postanı doğrulamış ve güncel onaylarını vermiş olmalısın. Askıdaki hesaplar öneri gönderemez.</p>
          <Link href="/hesap" className="mt-3 inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">
            Hesabıma git
          </Link>
        </div>
      )}
      <MySuggestions userId={live.user.id} />
    </>
  )
}

export default function SuggestPage() {
  return (
    <div className="px-safe mx-auto w-full max-w-3xl py-8 md:py-12">
      <h1 className="text-title font-bold text-primary">Kamp alanı öner</h1>
      <p className="mt-2 max-w-prose text-muted-foreground">Haritada olmayan bir kamp alanı mı biliyorsun? Bildir; moderatörler kontrol edip yayına alır. Bildiğin kadarını yaz, emin olmadığını boş bırak.</p>
      <div className="mt-8">
        <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
          <Content />
        </Suspense>
      </div>
    </div>
  )
}
