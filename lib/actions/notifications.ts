"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import { auth } from "@/auth"
import { toAuthzUser } from "@/lib/auth/session-user"
import { markAllRead, openNotification } from "@/lib/services/notifications"

const ID_RE = /^[a-z0-9]{10,40}$/
const LOGIN = `/giris?callbackUrl=${encodeURIComponent("/bildirimler")}`

/**
 * Bildirimi okundu işaretler ve hedefe yönlendirir (`redirect(href ?? "/bildirimler")`).
 * Yalnızca sahibinin bildirimi: başkasının/olmayan kimlik sessizce /bildirimler'e gider.
 * Kullanım: `<form action={openNotificationAction.bind(null, item.id)}>`.
 */
export async function openNotificationAction(id: string): Promise<void> {
  const user = toAuthzUser((await auth())?.user)
  if (!user || user.status === "DELETED") redirect(LOGIN)
  let target = "/bildirimler"
  if (typeof id === "string" && ID_RE.test(id)) {
    try {
      const res = await openNotification(user.id, id)
      if (res?.href) target = res.href
    } catch (err) {
      console.error("[openNotificationAction]", err)
    }
  }
  redirect(target)
}

/** Tüm bildirimleri okundu sayar (yalnızca kendi). Çağrıldığı sayfa yeniden çizilir (başlıktaki zil dahil). */
export async function markAllReadAction(): Promise<void> {
  const user = toAuthzUser((await auth())?.user)
  if (!user || user.status === "DELETED") redirect(LOGIN)
  try {
    await markAllRead(user.id)
  } catch (err) {
    console.error("[markAllReadAction]", err)
    return
  }
  // İstek zamanında çözülen sayfa/zil, eylem sonrası kendiliğinden tazelenmez
  revalidatePath("/bildirimler")
}
