"use client"

import Link from "next/link"
import { useActionState, useRef } from "react"

import { requestPasswordResetAction } from "@/lib/actions/auth"
import { initialActionState } from "@/lib/actions/types"
import { FormMessage, SubmitButton, TextField, fieldErrorsOf, useFocusFirstInvalid } from "@/components/auth/form-parts"

export function ForgotForm() {
  const [state, action] = useActionState(requestPasswordResetAction, initialActionState)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(formRef, state)

  return (
    <div className="flex flex-col gap-5">
      <form ref={formRef} action={action} className="flex flex-col gap-4">
        <FormMessage state={state} />
        <TextField
          label="E-posta"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          defaultValue={state.values?.email}
          errors={fieldErrorsOf(state, "email")}
        />
        <SubmitButton pendingLabel="Gönderiliyor…">Sıfırlama bağlantısı gönder</SubmitButton>
      </form>
      <p className="text-center text-[0.9375rem] text-muted-foreground">
        <Link href="/giris" className="prose-link">
          Girişe dön
        </Link>
      </p>
    </div>
  )
}
