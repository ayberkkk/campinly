import Link from "next/link"
import { connection } from "next/server"

import { auth } from "@/auth"
import { ConsentRedirect } from "@/components/auth/consent-redirect"
import { buttonVariants } from "@/components/ui/button"
import { UserMenu } from "@/components/layout/user-menu"
import { NotificationBell } from "@/components/notifications/notification-bell"
import { countUnread } from "@/lib/services/notifications"

/** Oturuma bağlı kısım: istek zamanında çözülür, başlıkta Suspense içinde kullanılır. */
export async function HeaderUser() {
  // Oturum çözümü istek zamanında yapılır (Cache Components: statik kabuğa girmez)
  await connection()
  const session = await auth()
  const user = session?.user

  if (!user) {
    return (
      <div className="flex items-center gap-1.5">
        <Link href="/giris" className={buttonVariants({ variant: "ghost", size: "default" })}>
          Giriş yap
        </Link>
        <Link href="/kayit" className={buttonVariants({ variant: "default", size: "default" })}>
          <span className="lg:hidden">Üye ol</span>
          <span className="hidden lg:inline">Ücretsiz üye ol</span>
        </Link>
      </div>
    )
  }

  // Zil: kişiye özel sayı, önbelleğe girmez (bu bileşen zaten istek zamanında çözülür)
  const unread = user.id ? await countUnread(user.id).catch(() => 0) : 0

  return (
    <div className="flex items-center gap-0.5">
      {user.needsConsent ? <ConsentRedirect /> : null}
      <NotificationBell unread={unread} />
      <UserMenu
        user={{
          username: user.username,
          name: user.name,
          email: user.email,
          image: user.image,
          role: user.role,
        }}
      />
    </div>
  )
}

export function HeaderUserFallback() {
  return <div className="h-11 w-36 animate-pulse rounded-lg bg-muted" aria-hidden="true" />
}
