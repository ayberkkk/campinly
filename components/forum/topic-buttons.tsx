"use client"

import { useActionState, useState, useTransition } from "react"
import { Bell, BellRing, Lock, LockOpen, Pin, PinOff } from "lucide-react"

import { chip } from "@/components/campsite/review-social-buttons"
import { setTopicFlagAction, toggleSubscriptionAction } from "@/lib/actions/forum"
import { initialActionState, type ActionState } from "@/lib/actions/types"
import { cn } from "@/lib/utils"

/** Konu takibi: iyimser güncelleme, hata olursa geri alınır. */
export function SubscribeButton({ topicId, initialOn }: { topicId: string; initialOn: boolean }) {
  const [on, setOn] = useState(initialOn)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function toggle() {
    if (pending) return
    const next = !on
    setOn(next)
    setError(null)
    const fd = new FormData()
    fd.set("topicId", topicId)
    fd.set("on", next ? "1" : "0")
    startTransition(async () => {
      const res = await toggleSubscriptionAction(initialActionState, fd).catch(() => ({ ok: false, message: "Bağlantı sorunu; tekrar dene." }) as ActionState)
      if (!res.ok) {
        setOn(!next)
        setError(res.message ?? "Kaydedilemedi.")
      }
    })
  }

  const Icon = on ? BellRing : Bell
  // Görünen etiket duruma göre değişir; durum ayrıca aria-pressed ile bildirilir
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1">
      <button type="button" onClick={toggle} aria-disabled={pending || undefined} aria-pressed={on} className={cn(chip, "border aria-disabled:opacity-60", on && "bg-accent text-primary")}>
        <span key={on ? "on" : "off"} className="inline-flex animate-in duration-150 ease-out-strong fade-in zoom-in-95 motion-reduce:animate-none">
          <Icon className="size-4" aria-hidden />
        </span>
        {on ? "Takip ediliyor" : "Konuyu takip et"}
      </button>
      {error ? (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      ) : null}
    </span>
  )
}

/** Moderatör: konuyu sabitle/kaldır ya da kilitle/aç. `on` = uygulanacak yeni durum. */
export function TopicFlagButton({ topicId, flag, on }: { topicId: string; flag: "pinned" | "locked"; on: boolean }) {
  const [state, formAction, pending] = useActionState(setTopicFlagAction, initialActionState)
  const Icon = flag === "pinned" ? (on ? Pin : PinOff) : on ? Lock : LockOpen
  const label = flag === "pinned" ? (on ? "Sabitle" : "Sabitlemeyi kaldır") : on ? "Kilitle" : "Kilidi aç"
  return (
    <form action={formAction} className="inline-flex flex-wrap items-center">
      <input type="hidden" name="topicId" value={topicId} />
      <input type="hidden" name="flag" value={flag} />
      <input type="hidden" name="on" value={on ? "1" : "0"} />
      <button type="submit" disabled={pending} className={cn(chip, "border")}>
        <Icon className="size-4" aria-hidden />
        {pending ? "Kaydediliyor…" : label}
      </button>
      {state.message && !state.ok ? (
        <span role="alert" className="text-xs text-destructive">
          {state.message}
        </span>
      ) : null}
    </form>
  )
}
