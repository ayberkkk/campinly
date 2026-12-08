"use client"

import Link from "next/link"
import { useActionState, useRef } from "react"

import { loginAction } from "@/lib/actions/auth"
import { initialActionState } from "@/lib/actions/types"
import { savePendingEmail } from "@/lib/ui/pending-email"
import { getAuthErrorMessage } from "@/components/auth/auth-error-messages"
import { GoogleButton, OrDivider } from "@/components/auth/google-button"
import { FormMessage, Notice, SubmitButton, TextField, fieldErrorsOf, useFocusFirstInvalid } from "@/components/auth/form-parts"

export function LoginForm({
  googleEnabled,
  callbackUrl,
  resetDone,
  errorCode,
}: {
  googleEnabled: boolean
  callbackUrl: string
  resetDone: boolean
  errorCode: string
}) {
  const [state, action] = useActionState(loginAction, initialActionState)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(formRef, state)

  const unverified = state.values?.unverified === "1"
  const errInfo = getAuthErrorMessage(errorCode)

  return (
    <div className="flex flex-col gap-5">
      {resetDone ? <Notice tone="success">Şifren güncellendi. Yeni şifrenle giriş yapabilirsin.</Notice> : null}
      {errorCode ? (
        <Notice tone="error">
          {errInfo.text}
          {errInfo.action ? (
            <>
              {" "}
              <Link href={errInfo.action.href} className="prose-link">
                {errInfo.action.label}
              </Link>
            </>
          ) : null}
        </Notice>
      ) : null}

      <form ref={formRef} action={action} className="flex flex-col gap-4">
        {callbackUrl ? <input type="hidden" name="callbackUrl" value={callbackUrl} /> : null}
        <FormMessage state={state} />
        {unverified ? (
          <p className="text-[0.9375rem]">
            E-postanı henüz doğrulamadın.{" "}
            <Link
              href="/dogrulama-bekleniyor"
              onClick={() => savePendingEmail(state.values?.email ?? "")}
              className="prose-link"
            >
              Doğrulama bağlantısını yeniden gönder
            </Link>
          </p>
        ) : null}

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
        <TextField
          label="Şifre"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          errors={fieldErrorsOf(state, "password")}
        />
        <div className="-mt-1 text-right">
          <Link href="/sifremi-unuttum" className="prose-link inline-flex min-h-9 items-center text-sm">
            Şifremi unuttum
          </Link>
        </div>
        <SubmitButton pendingLabel="Giriş yapılıyor…">Giriş yap</SubmitButton>
      </form>

      {googleEnabled ? (
        <>
          <OrDivider />
          <GoogleButton callbackUrl={callbackUrl || undefined} />
          <p className="-mt-2 text-center text-sm text-muted-foreground">
            İlk kez Google ile giriyorsan aydınlatma metnini ve açık rıza metnini onaylaman istenecek.
          </p>
        </>
      ) : null}

      <p className="text-center text-[0.9375rem] text-muted-foreground">
        Hesabın yok mu?{" "}
        <Link href="/kayit" className="prose-link">
          Üye ol
        </Link>
      </p>
    </div>
  )
}
