"use client"

import { useActionState } from "react"

import { FormMessage, SubmitButton } from "@/components/auth/form-parts"
import { updateNotificationPrefsAction } from "@/lib/actions/profile"
import { initialActionState } from "@/lib/actions/types"
import type { NotificationPrefs } from "@/lib/validation/profile"

const ROWS: { title: string; body: string; site: keyof NotificationPrefs; email: keyof NotificationPrefs }[] = [
  { title: "Forum yanıtları", body: "Takip ettiğin konuya yanıt gelince ya da iletin alıntılanınca", site: "notifyInAppTopicReply", email: "notifyEmailTopicReply" },
  { title: "Yorum yanıtları", body: "Yorumuna yanıt yazılınca", site: "notifyInAppReviewReply", email: "notifyEmailReviewReply" },
]

/** Doğal onay kutusu, anahtar görünümünde; form gönderimi ve klavye aynen çalışır. Dokunma alanı 44px. */
function Switch({ name, label, defaultChecked }: { name: string; label: string; defaultChecked: boolean }) {
  return (
    <label className="relative grid h-11 w-14 cursor-pointer place-items-center">
      <input
        type="checkbox"
        role="switch"
        name={name}
        value="on"
        defaultChecked={defaultChecked}
        aria-label={label}
        className="peer h-7 w-12 cursor-pointer appearance-none rounded-full bg-input outline-none transition-colors duration-150 checked:bg-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-offset-2 forced-colors:border"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-2 size-5 -translate-y-1/2 rounded-full bg-white transition-transform duration-150 ease-out-strong peer-checked:translate-x-5 forced-colors:bg-[CanvasText]"
      />
    </label>
  )
}

export function NotificationPrefsForm({ initial }: { initial: NotificationPrefs }) {
  const [state, action] = useActionState(updateNotificationPrefsAction, initialActionState)
  // React başarılı eylemden sonra formu ilk değerlere sıfırlar; onReset kaydedilen seçimi ekranda tutar
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="flex flex-col gap-5">
      <div>
        <div aria-hidden="true" className="grid grid-cols-[1fr_3.5rem_3.5rem] gap-x-2 text-center text-sm font-medium text-muted-foreground">
          <span />
          <span>Sitede</span>
          <span>E-posta</span>
        </div>
        {ROWS.map((r) => (
          <div key={r.site} role="group" aria-label={r.title} className="mt-3 grid grid-cols-[1fr_3.5rem_3.5rem] items-center gap-x-2">
            <div className="min-w-0 pr-2">
              <p className="font-semibold">{r.title}</p>
              <p className="text-sm leading-snug text-muted-foreground">{r.body}</p>
            </div>
            <Switch name={r.site} label={`${r.title}: sitede bildir`} defaultChecked={initial[r.site]} />
            <Switch name={r.email} label={`${r.title}: e-posta gönder`} defaultChecked={initial[r.email]} />
          </div>
        ))}
      </div>

      <p className="max-w-prose text-sm text-muted-foreground">
        “Sitede” kapalıysa o konuda e-posta da gelmez. Okumadığın bir bildirim varken aynı konu için yeniden e-posta göndermeyiz.
      </p>

      <SubmitButton pendingLabel="Kaydediliyor…" className="sm:w-auto sm:self-start">
        Tercihleri kaydet
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  )
}
