"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

const pill =
  "inline-flex h-11 items-center whitespace-nowrap rounded-full border px-3 text-sm sm:px-3.5 font-semibold transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"

/** Kart başlığındaki hap bağlantılar: giriş ↔ kayıt geçişi ve ana sayfa. */
export function AuthTopLinks() {
  const path = usePathname()
  return (
    <nav aria-label="Hızlı bağlantılar" className="flex items-center justify-end gap-1.5 sm:gap-2">
      {path === "/kayit" ? (
        <Link href="/giris" className={pill}>
          Giriş yap
        </Link>
      ) : path === "/giris" ? (
        <Link href="/kayit" className={pill}>
          Üye ol
        </Link>
      ) : null}
      {/* Çok dar ekranda gizli: logo zaten ana sayfaya gider */}
      <Link href="/" className={`${pill} max-[359px]:hidden`}>
        Ana sayfa
      </Link>
    </nav>
  )
}
