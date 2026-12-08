"use client"

import Link from "next/link"
import { useActionState, useRef } from "react"

import { resetPasswordAction } from "@/lib/actions/auth"
import { initialActionState } from "@/lib/actions/types"
import { FormMessage, SubmitButton, TextField, fieldErrorsOf, useFocusFirstInvalid } from "@/components/auth/form-parts"

export function ResetForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPasswordAction, initialActionState)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(formRef, state)

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <FormMessage state={state} />
      {state.ok === false && !state.fieldErrors ? (
        <p className="text-[0.9375rem]">
          <Link href="/sifremi-unuttum" className="prose-link">
            Yeni sıfırlama bağlantısı iste
          </Link>
        </p>
      ) : null}
      <TextField
        label="Yeni şifre"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        hint="En az 10 karakter."
        errors={fieldErrorsOf(state, "password")}
      />
      <TextField
        label="Yeni şifre (tekrar)"
        name="passwordConfirm"
        type="password"
        autoComplete="new-password"
        required
        errors={fieldErrorsOf(state, "passwordConfirm")}
      />
      <SubmitButton pendingLabel="Kaydediliyor…">Şifreyi güncelle</SubmitButton>
    </form>
  )
}
