import Link from "next/link"
import { connection } from "next/server"

import { auth } from "@/auth"
import { buttonVariants } from "@/components/ui/button"
import { UserMenu } from "@/components/layout/user-menu"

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
          Üye ol
        </Link>
      </div>
    )
  }

  return (
    <UserMenu
      user={{
        username: user.username,
        name: user.name,
        email: user.email,
        image: user.image,
      }}
    />
  )
}

export function HeaderUserFallback() {
  return <div className="h-11 w-36 animate-pulse rounded-lg bg-muted" aria-hidden="true" />
}
