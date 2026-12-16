import Link from "next/link"
import { BadgeCheck, Clock, CircleSlash } from "lucide-react"

import { AccountPanel } from "@/components/account/panel"
import type { MyClaims } from "@/lib/services/campsite-claim"

const dayFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric" })

const STATUS = {
  PENDING: { label: "İnceleniyor", icon: Clock },
  REJECTED: { label: "Onaylanmadı", icon: CircleSlash },
  REVOKED: { label: "Sahiplik kaldırıldı", icon: CircleSlash },
} as const

/** "İşletmelerim": sahip olunan kamplar ve başvuru durumları. Hiçbiri yoksa hiç çizilmez. */
export function MyBusinesses({ data }: { data: MyClaims }) {
  if (data.owned.length === 0 && data.claims.length === 0) return null
  return (
    <AccountPanel id="isletme-baslik" anchor="isletmelerim" title="İşletmelerim" lead="Sahibi olarak doğrulandığın kamplar ve işletme başvuruların.">
      <div className="flex flex-col gap-5">
        {data.owned.length > 0 ? (
          <ul className="flex flex-col gap-2.5">
            {data.owned.map((c) => (
              <li key={c.slug} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-card p-4">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-semibold break-words">
                    <BadgeCheck className="size-4 shrink-0 text-primary" aria-hidden="true" />
                    {c.title}
                  </p>
                  {c.place ? <p className="text-sm text-muted-foreground">{c.place}</p> : null}
                </div>
                <p className="flex flex-wrap gap-x-4">
                  <Link href={`/kamp/${c.slug}`} className="prose-link inline-flex min-h-11 items-center font-semibold">
                    Kamp sayfası
                  </Link>
                  <Link href={`/kamp/${c.slug}/bilgi`} className="prose-link inline-flex min-h-11 items-center font-semibold">
                    Bilgiyi güncelle
                  </Link>
                </p>
              </li>
            ))}
          </ul>
        ) : null}
        {data.claims.length > 0 ? (
          <div>
            <h3 className="mb-2 font-display text-lg font-semibold">Başvurular</h3>
            <ul className="flex flex-col gap-2">
              {data.claims.map((c) => {
                const s = STATUS[c.status]
                return (
                  <li key={c.id} className="rounded-xl bg-card px-4 py-3">
                    <p className="flex flex-wrap items-center justify-between gap-x-3">
                      <Link href={`/kamp/${c.campsite.slug}`} className="prose-link inline-flex min-h-11 items-center font-semibold break-words">
                        {c.campsite.title}
                      </Link>
                      <span className="inline-flex items-center gap-1.5 text-sm font-medium">
                        <s.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        {s.label}
                      </span>
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {dayFmt.format(new Date(c.createdAt))} tarihinde başvurdun
                      {c.reasonLabel ? ` · ${c.reasonLabel}` : ""}
                    </p>
                  </li>
                )
              })}
            </ul>
          </div>
        ) : null}
      </div>
    </AccountPanel>
  )
}
