import { Suspense } from "react"

import { AccountTabs, type AccountTabKey } from "@/components/account/account-tabs"

/** Hesap alt sayfalarının ortak çatısı: başlık, sekmeler, oturuma bağlı gövde (Suspense). */
export function AccountPageShell({
  current,
  title,
  lead,
  children,
}: {
  current: AccountTabKey
  title: string
  lead?: string
  children: React.ReactNode
}) {
  return (
    <div className="px-safe mx-auto w-full max-w-6xl py-8 md:py-14">
      <h1 className="text-title font-bold text-primary">{title}</h1>
      {lead ? <p className="mt-2 max-w-prose text-muted-foreground">{lead}</p> : null}
      <div className="mt-6">
        <AccountTabs current={current} />
      </div>
      <div className="mt-8 max-w-3xl">
        <Suspense fallback={<div className="h-40 animate-pulse rounded-lg bg-muted" aria-hidden="true" />}>{children}</Suspense>
      </div>
    </div>
  )
}
