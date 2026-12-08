"use client"

import { useSyncExternalStore } from "react"

const KEY = "campinly:pending-email"

/** E-postayı URL'ye koymadan kayıt/giriş sayfasından bekleme sayfasına taşır (yalnızca bu sekme). */
export function savePendingEmail(email: string) {
  try {
    if (email) sessionStorage.setItem(KEY, email)
  } catch {
    // depolama kapalıysa sessizce geç
  }
}

const subscribe = () => () => {}
const read = () => {
  try {
    return sessionStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function usePendingEmail(): string {
  return useSyncExternalStore(subscribe, read, () => null) ?? ""
}
