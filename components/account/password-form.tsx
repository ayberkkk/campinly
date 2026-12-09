"use client"

import { useActionState, useRef } from "react"

import { FormMessage, SubmitButton, TextField, fieldErrorsOf, useFocusFirstInvalid } from "@/components/auth/form-parts"
import { changePasswordAction, requestSetPasswordAction } from "@/lib/actions/account"
import { initialActionState } from "@/lib/actions/types"

/** Şifresi olan üye: mevcut + yeni + tekrar. Başarıda alanlar temizlenir. */
export function PasswordForm() {
  const [state, action] = useActionState(changePasswordAction, initialActionState)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(formRef, state)

  return (
    <form key={state.ok ? "ok" : "form"} ref={formRef} action={action} className="flex max-w-xl flex-col gap-5">
      <FormMessage state={state} />
      <TextField
        label="Mevcut şifre"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        required
        errors={fieldErrorsOf(state, "currentPassword")}
      />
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
      <SubmitButton pendingLabel="Kaydediliyor…" className="sm:w-auto sm:self-start">
        Şifreyi değiştir
      </SubmitButton>
    </form>
  )
}

/** Şifresiz (yalnızca Google) üye: e-postaya şifre belirleme bağlantısı gönderilir. */
export function SetPasswordRequest({ email }: { email: string }) {
  const [state, action] = useActionState(requestSetPasswordAction, initialActionState)
  return (
    <form action={action} className="flex max-w-xl flex-col gap-4">
      <FormMessage state={state} />
      <SubmitButton pendingLabel="Gönderiliyor…" className="sm:w-auto sm:self-start">
        {state.ok ? "Bağlantıyı yeniden gönder" : "Şifre belirleme bağlantısı gönder"}
      </SubmitButton>
      <p className="text-sm text-muted-foreground">
        Bağlantı <span className="font-medium text-foreground break-all">{email}</span> adresine gider.
      </p>
    </form>
  )
}
