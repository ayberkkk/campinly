"use client"

import { useActionState, useRef, useTransition } from "react"
import { Loader2 } from "lucide-react"

import { acceptConsentsAction, signOutAction } from "@/lib/actions/auth"
import { initialActionState } from "@/lib/actions/types"
import { ConsentFields } from "@/components/auth/consent-fields"
import { FormMessage, SubmitButton, useFocusFirstInvalid } from "@/components/auth/form-parts"
import { Button } from "@/components/ui/button"

export function ConsentForm({ callbackUrl }: { callbackUrl: string }) {
  const [state, action] = useActionState(acceptConsentsAction, initialActionState)
  const [signingOut, startTransition] = useTransition()
  const formRef = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(formRef, state)

  return (
    <div className="flex flex-col gap-4">
      <form ref={formRef} action={action} className="flex flex-col gap-4">
        {callbackUrl ? <input type="hidden" name="callbackUrl" value={callbackUrl} /> : null}
        <FormMessage state={state} />
        <ConsentFields state={state} />
        <SubmitButton pendingLabel="Kaydediliyor…" className="mt-1">
          Onayla ve devam et
        </SubmitButton>
      </form>
      <Button
        type="button"
        variant="ghost"
        size="lg"
        disabled={signingOut}
        onClick={() => startTransition(() => signOutAction())}
        className="w-full"
      >
        {signingOut ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
        Onaylamadan çıkış yap
      </Button>
    </div>
  )
}
