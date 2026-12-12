"use client"

import { useActionState, useId, useRef, useState } from "react"
import { TriangleAlert } from "lucide-react"

import { GoogleButton } from "@/components/auth/google-button"
import { FormMessage, SubmitButton, TextField, fieldErrorsOf, useFocusFirstInvalid } from "@/components/auth/form-parts"
import { deleteAccountAction } from "@/lib/actions/account"
import { initialActionState } from "@/lib/actions/types"
import { CONTENT_MODE_LABEL, CONTENT_MODES, usernameMatches, type ContentMode } from "@/lib/validation/account"
import { cn } from "@/lib/utils"

const OPTIONS = CONTENT_MODES.map((value) => ({ value, ...CONTENT_MODE_LABEL[value] }))

/** Hesap silme: tehlikeli eylem. Kullanıcı adını yazmadan düğme açılmaz. */
export function DeleteAccountForm({ username, hasPassword }: { username: string; hasPassword: boolean }) {
  const [state, action] = useActionState(deleteAccountAction, initialActionState)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(formRef, state)
  const legendId = useId()
  const [typed, setTyped] = useState("")
  const [mode, setMode] = useState<ContentMode>(
    state.values?.contentMode === "delete" ? "delete" : "anonymize",
  )
  const matches = usernameMatches(typed, username)

  const needsReauth = state.values?.reauth === "1"

  return (
    <>
    <form ref={formRef} action={action} className="flex max-w-xl flex-col gap-5">
      <FormMessage state={state} />

      <fieldset className="flex flex-col gap-2" aria-labelledby={legendId}>
        <legend id={legendId} className="mb-1 text-[0.9375rem] font-medium">
          Paylaştığın içeriklere ne olsun?
        </legend>
        {OPTIONS.map((o) => (
          <label
            key={o.value}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-lg border bg-card p-3 transition-colors hover:bg-destructive/5 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
              mode === o.value && "border-destructive/50 bg-destructive/5",
            )}
          >
            <input
              type="radio"
              name="contentMode"
              value={o.value}
              checked={mode === o.value}
              onChange={() => setMode(o.value)}
              className="mt-1 size-5 shrink-0 cursor-pointer accent-destructive outline-none"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-[0.9375rem] font-medium leading-snug">{o.title}</span>
              <span className="text-sm text-muted-foreground">{o.description}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <TextField
        label={`Onaylamak için kullanıcı adını yaz: ${username}`}
        name="confirmUsername"
        value={typed}
        onChange={(e) => setTyped(e.currentTarget.value)}
        hint="Silme düğmesi, kullanıcı adını doğru yazınca etkinleşir."
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required
        errors={fieldErrorsOf(state, "confirmUsername")}
      />

      {hasPassword ? (
        <TextField
          label="Şifren"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          errors={fieldErrorsOf(state, "password")}
        />
      ) : null}

      <div className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-3 text-[0.9375rem] leading-snug">
        <TriangleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
        <p>Bu işlem geri alınamaz. Favorilerin, kamp yaptıkların, bildirimlerin ve yüklediğin fotoğraflar silinir; oturumun kapanır.</p>
      </div>

      <SubmitButton
        pendingLabel="Siliniyor…"
        disabled={!matches}
        className="bg-destructive text-white hover:bg-destructive/90 focus-visible:border-destructive focus-visible:ring-destructive/30 sm:w-auto sm:self-start"
      >
        Hesabımı kalıcı olarak sil
      </SubmitButton>
    </form>
    {needsReauth ? (
      <div className="mt-4 max-w-xl">
        <GoogleButton callbackUrl="/hesap/gizlilik" label="Google ile yeniden giriş yap" />
      </div>
    ) : null}
    </>
  )
}
