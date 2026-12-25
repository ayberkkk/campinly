import type { Metadata } from "next"
import Link from "next/link"
import { connection } from "next/server"
import { LogOut } from "lucide-react"

import { auth } from "@/auth"
import { can } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { signOutAction } from "@/lib/actions/auth"
import { Button } from "@/components/ui/button"
import { AvatarEditor } from "@/components/account/avatar-editor"
import { BadgeList } from "@/components/account/badge-list"
import { CamperCard } from "@/components/account/camper-card"
import { NotificationPrefsForm } from "@/components/account/notification-prefs-form"
import { AccountPageShell } from "@/components/account/page-shell"
import { AccountPanel } from "@/components/account/panel"
import { MyBusinesses } from "@/components/account/my-businesses"
import { ProfileForm } from "@/components/account/profile-form"
import { ReviewNudge } from "@/components/account/review-nudge"
import { getLandingData } from "@/components/landing/data"
import { prisma } from "@/lib/db"
import { listMyClaims } from "@/lib/services/campsite-claim"
import { BADGES, listUserBadges } from "@/lib/services/badges"
import { getUserContributionCounts, listStayedWithoutReview } from "@/lib/services/campsites"
import { loadVisitedMap } from "@/lib/services/profile"
import { countOwnSuggestions } from "@/lib/services/suggest"
import { avatarUrl } from "@/lib/ui/avatar"

export const metadata: Metadata = { title: "Hesabım", robots: { index: false } }

const ROLE_LABELS = { MEMBER: null, MODERATOR: "Moderatör", ADMIN: "Yönetici" } as const

async function AccountInfo() {
  // Oturum çözümü istek zamanında yapılır (Cache Components: statik kabuğa girmez)
  await connection()
  const sessionUser = (await auth())?.user
  const id = sessionUser?.id
  // Puan veremeyen üyeye (doğrulanmamış, askıda, onay bekleyen) bekleyen listesi gösterilmez.
  const authzUser = toAuthzUser(sessionUser)
  const canReview = authzUser !== null && can(authzUser, "review.create")
  // Kendi profil ve tercih değerleri (kişiye özel, önbelleğe girmez)
  const me = id
    ? await prisma.user.findUnique({
        where: { id },
        select: {
          id: true,
          email: true,
          role: true,
          createdAt: true,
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
    : null
  if (!me) return <p className="text-muted-foreground">Oturum bulunamadı. Lütfen tekrar giriş yap.</p>

  const [counts, unreviewed, earned, suggestionCount, map, { outline }, businesses] = await Promise.all([
    getUserContributionCounts(me.id),
    listStayedWithoutReview(me.id, 10),
    listUserBadges(me.id),
    countOwnSuggestions(me.id),
    loadVisitedMap(me.id),
    getLandingData(),
    listMyClaims(me.id),
  ])
  const initial = me.displayName.trim().charAt(0).toLocaleUpperCase("tr") || "?"
  const photo = avatarUrl(me)

  return (
    <div className="flex flex-col gap-5">
      <CamperCard
        displayName={me.displayName}
        username={me.username}
        roleLabel={ROLE_LABELS[me.role]}
        joinedAt={me.createdAt}
        photo={photo}
        initial={initial}
        counts={counts}
        map={map}
        outline={outline}
      />

      <ReviewNudge camps={canReview ? unreviewed : []} />

      <AccountPanel
        id="rozet-baslik"
        title="Rozetlerin"
        lead={`${BADGES.length} rozetten ${earned.length} tanesini kazandın. Kazandıkların herkese açık profilinde görünür.`}
      >
        <BadgeList all={[...BADGES]} earned={new Set(earned.map((b) => b.code))} />
      </AccountPanel>

      <AccountPanel id="profil-duzenle-baslik" anchor="profil" title="Profilini düzenle">
        <div className="flex max-w-2xl flex-col gap-7">
          <AvatarEditor src={photo} initial={initial} canRemove={Boolean(photo)} />
          <ProfileForm initial={{ username: me.username, displayName: me.displayName, bio: me.bio, equipment: me.equipment }} />
        </div>
      </AccountPanel>

      <AccountPanel id="bildirim-tercih-baslik" anchor="bildirim-tercihleri" title="Bildirimler" lead="Neyi nereden haber verelim?">
        <div className="max-w-2xl">
          <NotificationPrefsForm
            initial={{
              notifyInAppTopicReply: me.notifyInAppTopicReply,
              notifyEmailTopicReply: me.notifyEmailTopicReply,
              notifyInAppReviewReply: me.notifyInAppReviewReply,
              notifyEmailReviewReply: me.notifyEmailReviewReply,
            }}
          />
        </div>
      </AccountPanel>

      <MyBusinesses data={businesses} />

      <AccountPanel id="oneri-baslik" title="Haritada eksik bir yer mi var?" lead="Bildiğin kamp alanını öner, inceleyip haritaya ekleyelim.">
        <p className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/kamp-oner" className="prose-link font-semibold">
            Kamp alanı öner
          </Link>
          {suggestionCount ? (
            <Link href="/kamp-oner#onerilerim" className="prose-link font-semibold">
              {suggestionCount} önerini gör
            </Link>
          ) : null}
        </p>
      </AccountPanel>

      <div className="flex flex-col gap-4 px-5 pt-2 sm:flex-row sm:items-center sm:justify-between sm:px-7">
        <p className="min-w-0 text-muted-foreground">
          Giriş yaptığın e-posta: <span className="font-medium break-all text-foreground">{me.email}</span>
        </p>
        <form action={signOutAction} className="shrink-0">
          <Button type="submit" variant="secondary" size="lg" className="w-full sm:w-auto">
            <LogOut aria-hidden="true" />
            Çıkış yap
          </Button>
        </form>
      </div>
    </div>
  )
}

export default function AccountPage() {
  return (
    <AccountPageShell current="profile" title="Hesabım" fallback={<div className="h-[26rem] animate-pulse rounded-3xl bg-muted" aria-hidden="true" />}>
      <AccountInfo />
    </AccountPageShell>
  )
}
