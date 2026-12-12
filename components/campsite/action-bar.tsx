import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"
import { Bookmark, Navigation } from "lucide-react"

import { auth } from "@/auth"
import { BarFavoriteButton } from "@/components/campsite/camp-status-buttons"
import { ShareButton } from "@/components/campsite/share-button"
import { buttonVariants } from "@/components/ui/button"
import { toAuthzUser } from "@/lib/auth/session-user"
import { getCampStatus } from "@/lib/services/camp-status"

const itemClass =
  "flex h-12 min-w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-1 text-xs leading-none font-medium text-muted-foreground"

function FavoriteSlot() {
  return (
    <span aria-hidden="true" className={itemClass}>
      <Bookmark className="size-5" />
      Favori
    </span>
  )
}

/** Kullanıcıya özel: giriş yoksa girişe götürür, varsa gerçek durumla aç/kapa. */
async function Favorite({ id, slug }: { id: string; slug: string }) {
  await connection()
  const user = toAuthzUser((await auth())?.user)
  if (!user) {
    return (
      <Link href={`/giris?callbackUrl=${encodeURIComponent(`/kamp/${slug}`)}`} className={`${itemClass} outline-none transition-[background-color,transform,translate,scale] duration-150 ease-out-strong focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-95 active:bg-muted`}>
        <Bookmark aria-hidden="true" className="size-5" />
        Favori
        <span className="sr-only">: giriş yapıp favoriye ekle</span>
      </Link>
    )
  }
  const s = await getCampStatus(user.id, id)
  return <BarFavoriteButton initial={s.favorite} />
}

/**
 * Mobil sabit eylem çubuğu: [Yol tarifi · Favori · Paylaş]. Alt sekme çubuğunun hemen üstünde durur
 * (aynı yükseklik değişkeni + güvenli alan); masaüstünde yoktur (orada başlıkta ve yan kartta).
 */
export function CampActionBar({ id, slug, title, directionsHref }: { id: string; slug: string; title: string; directionsHref: string }) {
  return (
    <div
      role="region"
      aria-label="Hızlı eylemler"
      className="fixed inset-x-0 bottom-[calc(var(--tabbar-height)+env(safe-area-inset-bottom,0px))] z-30 border-t bg-background md:hidden"
    >
      <div className="px-safe mx-auto flex max-w-md items-center gap-2 py-2">
        <a href={directionsHref} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "lg", className: "min-w-0 flex-1" })}>
          <Navigation aria-hidden="true" data-icon="inline-start" />
          Yol tarifi
          <span className="sr-only"> (Google Haritalar, yeni sekmede açılır)</span>
        </a>
        <Suspense fallback={<FavoriteSlot />}>
          <Favorite id={id} slug={slug} />
        </Suspense>
        <ShareButton title={title} />
      </div>
    </div>
  )
}
