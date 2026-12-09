"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

const pill =
  "inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-semibold transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"

/** Kart başlığındaki hap bağlantılar: giriş ↔ kayıt geçişi ve ana sayfa. */
export function AuthTopLinks() {
  const path = usePathname()
  return (
    <nav aria-label="Hızlı bağlantılar" className="flex flex-wrap items-center justify-end gap-2">
      {path === "/kayit" ? (
        <Link href="/giris" className={pill}>
          Giriş yap
        </Link>
      ) : path === "/giris" ? (
        <Link href="/kayit" className={pill}>
          Üye ol
        </Link>
      ) : null}
      <Link href="/" className={pill}>
        Ana sayfa
      </Link>
    </nav>
  )
}
