"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useActionState, useEffect, useRef } from "react"

import { registerAction } from "@/lib/actions/auth"
import { initialActionState } from "@/lib/actions/types"
import { savePendingEmail } from "@/lib/ui/pending-email"
import { GoogleButton, OrDivider } from "@/components/auth/google-button"
import { ConsentFields } from "@/components/auth/consent-fields"
import { FormMessage, SubmitButton, TextField, fieldErrorsOf, useFocusFirstInvalid } from "@/components/auth/form-parts"

export function RegisterForm({ googleEnabled }: { googleEnabled: boolean }) {
  const [state, action] = useActionState(registerAction, initialActionState)
  const formRef = useRef<HTMLFormElement>(null)
  const router = useRouter()
  useFocusFirstInvalid(formRef, state)

  // Başarıda form sıfırlanır; e-postayı gönderim anında sessionStorage'a al (URL'ye koyma).
  useEffect(() => {
    if (state.ok) router.push("/dogrulama-bekleniyor")
  }, [state.ok, router])

  const v = state.values ?? {}

  return (
    <div className="flex flex-col gap-5">
      {/* Google üstte: en kısa yol. E-posta onayı gerekmez, adresi Google doğrulamıştır. */}
      {googleEnabled ? (
        <>
          <GoogleButton label="Google ile üye ol" />
          <p className="-mt-2 text-center text-sm text-muted-foreground">İlk girişinde aydınlatma metnini ve açık rıza metnini onaylaman istenecek.</p>
          <OrDivider />
        </>
      ) : null}

      <form
        ref={formRef}
        action={action}
        onSubmit={(e) => {
          const el = e.currentTarget.elements.namedItem("email")
          if (el instanceof HTMLInputElement) savePendingEmail(el.value.trim())
        }}
        className="flex flex-col gap-4"
      >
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
          defaultValue={v.email}
          errors={fieldErrorsOf(state, "email")}
        />
        <TextField
          label="Kullanıcı adı"
          name="username"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          defaultValue={v.username}
          hint="3-20 karakter. Küçük harf, rakam ve alt çizgi (_) kullanabilirsin."
          errors={fieldErrorsOf(state, "username")}
        />
        <TextField
          label="Şifre"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          hint="En az 10 karakter."
          errors={fieldErrorsOf(state, "password")}
        />
        <TextField
          label="Şifre (tekrar)"
          name="passwordConfirm"
          type="password"
          autoComplete="new-password"
          required
          errors={fieldErrorsOf(state, "passwordConfirm")}
        />

        <ConsentFields state={state} />

        <SubmitButton pendingLabel="Hesap oluşturuluyor…" className="mt-1">
          Ücretsiz üye ol
        </SubmitButton>
      </form>

      <p className="text-center text-[0.9375rem] text-muted-foreground">
        Zaten üye misin?{" "}
        <Link href="/giris" className="prose-link">
          Giriş yap
        </Link>
      </p>
    </div>
  )
}
