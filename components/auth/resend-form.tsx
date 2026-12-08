"use client"

import { useActionState, useRef } from "react"

import { resendVerificationAction } from "@/lib/actions/auth"
import { initialActionState } from "@/lib/actions/types"
import { usePendingEmail } from "@/lib/ui/pending-email"
import { FormMessage, SubmitButton, TextField, fieldErrorsOf, useFocusFirstInvalid } from "@/components/auth/form-parts"

export function ResendForm({ email: queryEmail }: { email: string }) {
  const stored = usePendingEmail()
  const email = queryEmail || stored
  const [state, action] = useActionState(resendVerificationAction, initialActionState)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(formRef, state)

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4">
      <FormMessage state={state} />
      <TextField
        key={email}
        label="E-posta"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        defaultValue={state.values?.email ?? email}
        errors={fieldErrorsOf(state, "email")}
      />
      <SubmitButton variant="outline" pendingLabel="Gönderiliyor…">
        Doğrulama bağlantısını yeniden gönder
      </SubmitButton>
    </form>
  )
}
