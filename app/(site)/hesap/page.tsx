import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"

import { auth } from "@/auth"
import { signOutAction } from "@/lib/actions/auth"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { BadgeList } from "@/components/account/badge-list"
import { Contributions, ReviewNudge } from "@/components/account/contributions"
import { NotificationPrefsForm } from "@/components/account/notification-prefs-form"
import { ProfileForm } from "@/components/account/profile-form"
import { AccountTabs } from "@/components/account/account-tabs"
import { AvatarEditor } from "@/components/account/avatar-editor"
import { prisma } from "@/lib/db"
import { avatarUrl } from "@/lib/ui/avatar"
import { BADGES, listUserBadges } from "@/lib/services/badges"
import { getUserContributionCounts, listStayedWithoutReview } from "@/lib/services/campsites"
import { countOwnSuggestions } from "@/lib/services/suggest"

export const metadata: Metadata = { title: "Hesabım", robots: { index: false } }

const ROLE_LABELS = { MEMBER: "Üye", MODERATOR: "Moderatör", ADMIN: "Yönetici" } as const

async function AccountInfo() {
  // Oturum çözümü istek zamanında yapılır (Cache Components: statik kabuğa girmez)
  await connection()
  const session = await auth()
  const user = session?.user
  if (!user) return <p className="text-muted-foreground">Oturum bulunamadı. Lütfen tekrar giriş yap.</p>

  const name = user.username ?? user.name ?? user.email ?? "Hesabım"
  const [counts, unreviewed, me, earned, suggestionCount] = await Promise.all([
    user.id ? getUserContributionCounts(user.id) : null,
    user.id ? listStayedWithoutReview(user.id, 50) : [],
    // Kendi profil ve tercih değerleri (kişiye özel, önbelleğe girmez)
    user.id
      ? prisma.user.findUnique({
          where: { id: user.id },
          select: {
            username: true,
            avatarKey: true,
            image: true,
            displayName: true,
            bio: true,
            equipment: true,
            notifyInAppTopicReply: true,
            notifyEmailTopicReply: true,
            notifyInAppReviewReply: true,
            notifyEmailReviewReply: true,
          },
        })
      : null,
    user.id ? listUserBadges(user.id) : [],
    user.id ? countOwnSuggestions(user.id) : 0,
  ])
  const initial = name.trim().charAt(0).toLocaleUpperCase("tr") || "?"
  const photo = avatarUrl(me ?? { image: user.image })

  return (
    <>
      <div className="flex items-center gap-4">
        <Avatar className="size-16">
          {photo ? <AvatarImage src={photo} alt="" /> : null}
          <AvatarFallback className="bg-primary text-2xl font-semibold text-primary-foreground">{initial}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="truncate font-display text-2xl font-semibold">{name}</p>
          <p className="text-sm text-muted-foreground">{ROLE_LABELS[user.role] ?? "Üye"}</p>
        </div>
      </div>

      {counts ? <Contributions counts={counts} suggestionCount={suggestionCount} /> : null}
      <ReviewNudge camps={unreviewed} />

      {me ? (
        <>
          <section aria-labelledby="rozet-baslik" className="mt-10">
            <h2 id="rozet-baslik" className="font-display text-[1.5rem] leading-tight font-semibold">
              Rozetlerin
            </h2>
            <p className="mt-1 mb-4 text-muted-foreground">Katkı yaptıkça kazanırsın; kazandıkların herkese açık profilinde görünür.</p>
            <BadgeList all={[...BADGES]} earned={new Set(earned.map((b) => b.code))} />
          </section>

          <section aria-labelledby="foto-baslik" className="mt-10">
            <h2 id="foto-baslik" className="mb-4 font-display text-[1.5rem] leading-tight font-semibold">
              Profil fotoğrafın
            </h2>
            <AvatarEditor src={photo} initial={initial} canRemove={Boolean(me.avatarKey)} />
          </section>

          <section aria-labelledby="profil-duzenle-baslik" className="mt-10">
            <h2 id="profil-duzenle-baslik" className="mb-4 font-display text-[1.5rem] leading-tight font-semibold">
              Profilini düzenle
            </h2>
            <ProfileForm initial={{ username: me.username, displayName: me.displayName, bio: me.bio, equipment: me.equipment }} />
            <p className="mt-4 text-sm">
              <Link href={`/u/${me.username}`} className="font-medium text-primary underline underline-offset-4">
                Herkese açık profilini gör
              </Link>
            </p>
          </section>

          <section id="bildirim-tercihleri" aria-labelledby="bildirim-tercih-baslik" className="mt-10 scroll-mt-24">
            <h2 id="bildirim-tercih-baslik" className="mb-4 font-display text-[1.5rem] leading-tight font-semibold">
              Bildirim tercihleri
            </h2>
            <NotificationPrefsForm
              initial={{
                notifyInAppTopicReply: me.notifyInAppTopicReply,
                notifyEmailTopicReply: me.notifyEmailTopicReply,
                notifyInAppReviewReply: me.notifyInAppReviewReply,
                notifyEmailReviewReply: me.notifyEmailReviewReply,
              }}
            />
          </section>
        </>
      ) : null}

      <h2 className="mt-10 font-display text-[1.5rem] leading-tight font-semibold">Hesap bilgilerin</h2>
      <dl className="mt-3 divide-y divide-border border-y">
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
