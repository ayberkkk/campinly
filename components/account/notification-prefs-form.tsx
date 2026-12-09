"use client"

import { useActionState } from "react"

import { CheckField, FormMessage, SubmitButton } from "@/components/auth/form-parts"
import { updateNotificationPrefsAction } from "@/lib/actions/profile"
import { initialActionState } from "@/lib/actions/types"
import type { NotificationPrefs } from "@/lib/validation/profile"


export function NotificationPrefsForm({ initial }: { initial: NotificationPrefs }) {
  const [state, action] = useActionState(updateNotificationPrefsAction, initialActionState)
  return (
    <form action={action} className="flex max-w-xl flex-col gap-6">
      <FormMessage state={state} />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold">Forum: yanıt ve alıntı</legend>
        <CheckField name="notifyInAppTopicReply" defaultChecked={initial.notifyInAppTopicReply}>
          Takip ettiğim konulara yanıt yazılınca ya da iletim alıntılanınca sitede bildir
        </CheckField>
        <CheckField name="notifyEmailTopicReply" defaultChecked={initial.notifyEmailTopicReply}>
          Aynı durumlarda e-posta gönder
        </CheckField>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-semibold">Yorumlar: yanıt</legend>
        <CheckField name="notifyInAppReviewReply" defaultChecked={initial.notifyInAppReviewReply}>
          Yorumuma yanıt yazılınca sitede bildir
        </CheckField>
        <CheckField name="notifyEmailReviewReply" defaultChecked={initial.notifyEmailReviewReply}>
          Aynı durumda e-posta gönder
        </CheckField>
      </fieldset>

      <p className="text-sm text-muted-foreground">
        Sitede bildirimi kapatırsan o tür için bildirim kaydı da, e-posta da oluşmaz. E-posta yalnızca doğrulanmış adresine gider; aynı konu için okumadığın bir bildirim varken tekrar e-posta göndermeyiz.
      </p>

      <SubmitButton pendingLabel="Kaydediliyor…" className="sm:w-auto sm:self-start">
        Tercihleri kaydet
      </SubmitButton>
    </form>
  )
}
