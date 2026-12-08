"use client"

import Link from "next/link"
import { useActionState } from "react"

import { verifyEmailAction } from "@/lib/actions/auth"
import { initialActionState } from "@/lib/actions/types"
import { FormMessage, Notice, SubmitButton } from "@/components/auth/form-parts"
import { buttonVariants } from "@/components/ui/button"

/** Token yalnızca butona basılınca tüketilir (e-posta tarayıcıları linki önceden açabilir). */
export function VerifyEmailForm({ token }: { token: string }) {
  const [state, action] = useActionState(verifyEmailAction, initialActionState)

  if (state.ok) {
    return (
      <div className="flex flex-col gap-5">
        <Notice tone="success">{state.message ?? "E-postan doğrulandı. Artık giriş yapabilirsin."}</Notice>
        <Link href="/giris" className={buttonVariants({ size: "lg", className: "w-full" })}>
          Giriş yap
        </Link>
      </div>
    )
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <FormMessage state={state} />
      <SubmitButton pendingLabel="Doğrulanıyor…">E-postamı doğrula</SubmitButton>
      {state.ok === false ? (
        <p className="text-center text-[0.9375rem] text-muted-foreground">
          Bağlantının süresi dolmuş olabilir.{" "}
          <Link href="/dogrulama-bekleniyor" className="prose-link">
            Yeni bağlantı iste
          </Link>
        </p>
      ) : null}
    </form>
  )
}
