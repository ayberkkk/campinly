import type { Metadata } from "next"
import { Suspense } from "react"
import { connection } from "next/server"

import { auth } from "@/auth"
import { signOutAction } from "@/lib/actions/auth"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Contributions, ReviewNudge } from "@/components/account/contributions"
import { AccountTabs } from "@/components/account/user-camp-list"
import { getUserContributionCounts, listStayedWithoutReview } from "@/lib/services/campsites"

export const metadata: Metadata = { title: "Hesabım", robots: { index: false } }

const ROLE_LABELS = { MEMBER: "Üye", MODERATOR: "Moderatör", ADMIN: "Yönetici" } as const

async function AccountInfo() {
  // Oturum çözümü istek zamanında yapılır (Cache Components: statik kabuğa girmez)
  await connection()
  const session = await auth()
  const user = session?.user
  if (!user) return <p className="text-muted-foreground">Oturum bulunamadı. Lütfen tekrar giriş yap.</p>

  const name = user.username ?? user.name ?? user.email ?? "Hesabım"
  const [counts, unreviewed] = await Promise.all([
    user.id ? getUserContributionCounts(user.id) : null,
    user.id ? listStayedWithoutReview(user.id, 50) : [],
  ])
  const initial = name.trim().charAt(0).toLocaleUpperCase("tr") || "?"

  return (
    <>
      <div className="flex items-center gap-4">
        <Avatar className="size-16">
          {user.image ? <AvatarImage src={user.image} alt="" /> : null}
          <AvatarFallback className="bg-primary text-2xl font-semibold text-primary-foreground">{initial}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="truncate font-display text-2xl font-semibold">{name}</p>
          <p className="text-sm text-muted-foreground">{ROLE_LABELS[user.role] ?? "Üye"}</p>
        </div>
      </div>

      {counts ? <Contributions counts={counts} /> : null}
      <ReviewNudge camps={unreviewed} />

      <dl className="mt-8 divide-y divide-border border-y">
        <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted-foreground">E-posta</dt>
          <dd className="break-all">{user.email}</dd>
        </div>
        <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted-foreground">Kullanıcı adı</dt>
          <dd>{user.username}</dd>
        </div>
      </dl>

      <form action={signOutAction} className="mt-6">
        <Button type="submit" variant="outline" size="lg" className="w-full sm:w-auto">
          Çıkış yap
        </Button>
      </form>
    </>
  )
}

export default function AccountPage() {
  return (
    <div className="px-safe mx-auto w-full max-w-6xl py-8 md:py-14">
      <h1 className="text-title font-bold text-primary">Hesabım</h1>
      <div className="mt-6">
        <AccountTabs current="profile" />
      </div>
      <div className="mt-8 max-w-3xl">
        <Suspense fallback={<div className="h-40 animate-pulse rounded-lg bg-muted" aria-hidden="true" />}>
          <AccountInfo />
        </Suspense>
      </div>
    </div>
  )
}
