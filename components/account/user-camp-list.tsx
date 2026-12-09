import Image from "next/image"
import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"
import { Bookmark, Tent } from "lucide-react"

import { auth } from "@/auth"
import { CampCard, CampCardSkeleton } from "@/components/campsite/camp-card"
import { buttonVariants } from "@/components/ui/button"
import { listUserCampsites, USER_LIST_LIMIT, type UserCampsiteList } from "@/lib/services/campsites"
import { cn } from "@/lib/utils"

export const USER_LIST_COPY = {
  favorite: {
    title: "Favorilerim",
    lead: "Kaydettiğin kamp alanları. Kamp sayfasındaki “Favoriye ekle” ile listene eklersin.",
    empty: "Henüz favorin yok. Beğendiğin bir kamp alanını sayfasından favoriye ekle, burada dursun.",
    Icon: Bookmark,
  },
  stayed: {
    title: "Kamp yaptıklarım",
    lead: "“Burada kamp yaptım” dediğin yerler. Gittiğin yerlerin kaydını burada tutarsın.",
    empty: "Henüz işaretlediğin bir yer yok. Kamp yaptığın alanın sayfasında “Burada kamp yaptım”a dokun.",
    Icon: Tent,
  },
} as const

export function AccountTabs({ current }: { current: UserCampsiteList | "profile" }) {
  const tabs = [
    { key: "profile", href: "/hesap", label: "Genel" },
    { key: "favorite", href: "/hesap/favoriler", label: "Favorilerim" },
    { key: "stayed", href: "/hesap/kamp-yaptiklarim", label: "Kamp yaptıklarım" },
  ] as const
  return (
    <nav aria-label="Hesap bölümleri" className="-mx-1 flex gap-1 overflow-x-auto overflow-y-hidden border-b">
      {tabs.map((t) => {
        const active = t.key === current
        return (
          <Link
            key={t.key}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 text-[0.9375rem] font-medium transition-colors",
              active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        )
      })}
    </nav>
  )
}

export async function UserCampList({ list }: { list: UserCampsiteList }) {
  // Oturuma bağlı: istek zamanında çözülür, statik kabuğa girmez
  await connection()
  const user = (await auth())?.user
  if (!user?.id) return <p className="text-muted-foreground">Oturum bulunamadı. Lütfen tekrar giriş yap.</p>

  const items = await listUserCampsites(user.id, list)
  const copy = USER_LIST_COPY[list]

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-lg border border-dashed p-6 sm:p-8">
        <Image src="/cizim/bos-favori.png" alt="" width={192} height={192} className="size-32 sm:size-40" />
        <p className="max-w-prose text-muted-foreground">{copy.empty}</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/harita" className={buttonVariants({ size: "lg" })}>
            Haritada keşfet
          </Link>
          <Link href="/kamp-alanlari" className={buttonVariants({ variant: "outline", size: "lg" })}>
            Kamp alanları listesi
          </Link>
        </div>
      </div>
    )
  }

  return (
    <>
      <p className="text-sm text-muted-foreground">
        {items.length >= USER_LIST_LIMIT ? `En yeni ${USER_LIST_LIMIT} kayıt gösteriliyor.` : `${items.length} kamp alanı`}
      </p>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((c, i) => (
          <li key={c.id} className="flex">
            <CampCard item={c} priority={i < 3} className="w-full" />
          </li>
        ))}
      </ul>
    </>
  )
}

export function UserCampListSkeleton() {
  return (
    <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <li key={i} className="flex">
          <CampCardSkeleton />
        </li>
      ))}
    </ul>
  )
}

export function UserCampListPage({ list }: { list: UserCampsiteList }) {
  const copy = USER_LIST_COPY[list]
  return (
    <div className="px-safe mx-auto w-full max-w-6xl py-8 md:py-14">
      <h1 className="text-title font-bold text-primary">{copy.title}</h1>
      <p className="mt-2 max-w-prose text-muted-foreground">{copy.lead}</p>
      <div className="mt-6">
        <AccountTabs current={list} />
      </div>
      <div className="mt-6">
        <Suspense fallback={<UserCampListSkeleton />}>
          <UserCampList list={list} />
        </Suspense>
      </div>
    </div>
  )
}
