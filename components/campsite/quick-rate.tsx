import Link from "next/link"
import { connection } from "next/server"

import { auth } from "@/auth"
import { QuickRateForm } from "@/components/campsite/quick-rate-form"
import { can } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { getOwnReview } from "@/lib/services/reviews"

const monthFmt = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" })

/** Bu ay dahil son 24 ay (UTC; parseVisitMonth ile aynı takvim). */
function recentMonths(now = new Date()) {
  return Array.from({ length: 24 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))
    return { value: d.toISOString().slice(0, 7), label: monthFmt.format(d) }
  })
}

/** Kişiye özel; önbellekli kamp sayfasında Suspense ile akar. Puanlamış ya da yorum yazamayan üyeye hiçbir şey göstermez. */
export async function QuickRate({ id, slug }: { id: string; slug: string }) {
  await connection()
  const user = toAuthzUser((await auth())?.user)
  if (!user) {
    return (
      <p id="puan-ver" className="mt-3">
        <Link href={`/giris?callbackUrl=${encodeURIComponent(`/kamp/${slug}#puan-ver`)}`} className="prose-link inline-flex min-h-11 items-center text-[0.9375rem] font-medium">
          Puan vermek için giriş yap
        </Link>
      </p>
    )
  }
  if (!can(user, "review.create") || (await getOwnReview(id, user.id))) return null
  return <QuickRateForm slug={slug} months={recentMonths()} />
}
