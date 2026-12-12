"use client"

import Link from "next/link"
import { useActionState, useRef } from "react"

import { resendVerificationAction, verifyEmailAction } from "@/lib/actions/auth"
import { initialActionState } from "@/lib/actions/types"
import { FormMessage, Notice, SubmitButton, TextField, fieldErrorsOf, useFocusFirstInvalid } from "@/components/auth/form-parts"
import { buttonVariants } from "@/components/ui/button"

/** 6 haneli e-posta kodu: tek alan (yapıştırma ve telefonun kod önerisi çalışsın), altında yeni kod isteği. */
export function VerifyCodeForm() {
  const [state, verify] = useActionState(verifyEmailAction, initialActionState)
  const [resent, resend] = useActionState(resendVerificationAction, initialActionState)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(formRef, state)

  if (state.ok) {
    return (
      <div className="flex flex-col gap-5">
        <Notice tone="success">{state.message}</Notice>
        <Link href="/giris" className={buttonVariants({ size: "lg", className: "w-full" })}>
          Giriş yap
        </Link>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-8">
      <form ref={formRef} action={verify} className="flex flex-col gap-4">
        <FormMessage state={state} />
        <TextField
          label="Doğrulama kodu"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          enterKeyHint="done"
          maxLength={12}
          required
          hint="Kod 5 dakika geçerlidir."
          errors={fieldErrorsOf(state, "code")}
          className="h-16 text-center font-display text-3xl font-bold tracking-[0.3em] tabular-nums md:text-3xl"
        />
        <SubmitButton pendingLabel="Doğrulanıyor…">Hesabımı aç</SubmitButton>
      </form>

      <form action={resend} className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Kod gelmedi mi?</h2>
        <p className="-mt-2 text-[0.9375rem] text-muted-foreground">İstenmeyenler klasörüne de bak. Süresi dolduysa yenisini iste.</p>
        <FormMessage state={resent} />
        <SubmitButton variant="outline" pendingLabel="Gönderiliyor…">
          Yeni kod gönder
        </SubmitButton>
      </form>
    </div>
  )
}
