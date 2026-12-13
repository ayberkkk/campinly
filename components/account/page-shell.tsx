import { Suspense } from "react"

import { AccountTabs, type AccountTabKey } from "@/components/account/account-tabs"

/** Hesap sayfalarının ortak çatısı: geniş ekranda solda menü, dar ekranda üstte haplar; oturuma bağlı gövde Suspense içinde. */
export function AccountPageShell({
  current,
  title,
  lead,
  fallback,
  children,
}: {
  current: AccountTabKey
  title: string
  lead?: string
  fallback?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="px-safe mx-auto w-full max-w-6xl py-6 md:py-10">
      <h1 className="text-title font-bold text-primary">{title}</h1>
      {lead ? <p className="mt-2 max-w-prose text-muted-foreground">{lead}</p> : null}
      <div className="mt-5 grid gap-6 lg:mt-7 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
        <AccountTabs current={current} />
        <div className="min-w-0">
          <Suspense fallback={fallback ?? <div className="h-72 animate-pulse rounded-3xl bg-muted" aria-hidden="true" />}>{children}</Suspense>
        </div>
      </div>
    </div>
  )
}
