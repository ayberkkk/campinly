"use client"

import { useEffect } from "react"
import { usePathname, useRouter } from "next/navigation"

import { CONSENT_PATH } from "@/lib/auth/consent-path"

/**
 * Güncel KVKK onayı eksik üyeyi onay sayfasına götürür. Proxy de yönlendirir ama yalnızca çerezdeki (giriş anındaki)
 * bilgiye bakar: metin sürümü artınca oturumu açık kalanları kaçırır ve bütün eylemleri "yetkin yok" der.
 * Başlıktaki kullanıcı alanı durumu DB'den tazelediği için burada kesin bilinir.
 */
export function ConsentRedirect() {
  const pathname = usePathname()
  const router = useRouter()
  useEffect(() => {
    if (pathname === CONSENT_PATH || pathname.startsWith("/yasal")) return
    const back = pathname + window.location.search
    router.replace(`${CONSENT_PATH}?callbackUrl=${encodeURIComponent(back)}`)
  }, [pathname, router])
  return null
}
