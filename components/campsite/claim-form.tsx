"use client"

import Link from "next/link"
import { useActionState, useEffect, useId, useRef } from "react"
import { CircleAlert, CircleCheck } from "lucide-react"

import { CheckField, FormMessage, SubmitButton, TextField, fieldErrorsOf, useFocusFirstInvalid } from "@/components/auth/form-parts"
import { TextAreaField } from "@/components/suggest/fields"
import { buttonVariants } from "@/components/ui/button"
import { submitCampsiteClaimAction } from "@/lib/actions/campsite-claim"
import { initialActionState } from "@/lib/actions/types"
import { CLAIM_ROLE_LABEL } from "@/lib/admin-labels"
import { CLAIM_NAME_MAX, CLAIM_NOTE_MAX, CLAIM_PHONE_MAX, CLAIM_ROLES } from "@/lib/validation/campsite-claim"

export type ClaimFormInitial = { contactName: string; role: string; phone: string; note: string }

/** Rol seçimi: üç seçenekli parça (TriStateField ile aynı görünüm), zorunlu; hata metni alanla ilişkilidir. */
function RoleField({ defaultValue, errors }: { defaultValue: string; errors?: string[] }) {
  const errId = useId()
  const invalid = Boolean(errors?.length)
  return (
    <fieldset className="min-w-0" aria-describedby={invalid ? errId : undefined}>
      <legend className="mb-1.5 text-[0.9375rem] font-medium">Bu işletmedeki rolün</legend>
      <div className="inline-flex w-full overflow-hidden rounded-lg border border-input sm:w-auto">
        {CLAIM_ROLES.map((r, i) => (
          <label key={r} className="relative flex-1 cursor-pointer sm:flex-none">
            <input type="radio" name="role" value={r} defaultChecked={defaultValue === r} aria-invalid={invalid && i === 0 ? true : undefined} className="peer sr-only" />
            <span className="flex min-h-11 items-center justify-center border-r px-4 text-[0.9375rem] font-medium transition-colors duration-150 last:border-r-0 hover:bg-accent active:bg-accent peer-checked:bg-primary peer-checked:text-primary-foreground peer-checked:hover:bg-primary peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 peer-focus-visible:ring-inset">
              {CLAIM_ROLE_LABEL[r]}
            </span>
          </label>
        ))}
      </div>
      {invalid ? (
        <p id={errId} className="mt-1.5 flex items-start gap-1.5 text-sm font-medium text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{errors!.join(" ")}</span>
        </p>
      ) : null}
    </fieldset>
  )
}

/** İşletme sahiplenme başvurusu. `initial`: bekleyen başvuru varsa forma geri doldurulur (gönderim eskisinin yerine geçer). */
export function CampsiteClaimForm({ slug, initial, updating }: { slug: string; initial?: ClaimFormInitial; updating?: boolean }) {
  const [state, action] = useActionState(submitCampsiteClaimAction, initialActionState)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(formRef, state)
  const v: Record<string, string | undefined> = state.values ?? initial ?? {}
  const err = (k: string) => fieldErrorsOf(state, k)

  if (state.ok) return <SuccessPanel slug={slug} message={state.message} />

  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-7">
      <input type="hidden" name="slug" value={slug} />
      <FormMessage state={state} />

      <TextField label="Ad soyad" name="contactName" defaultValue={v.contactName} maxLength={CLAIM_NAME_MAX} errors={err("contactName")} autoComplete="name" required />
      <RoleField defaultValue={v.role ?? ""} errors={err("role")} />
      <TextField
        label="İşletme telefonu"
        name="phone"
        type="tel"
        inputMode="tel"
        defaultValue={v.phone}
        maxLength={CLAIM_PHONE_MAX}
        errors={err("phone")}
        autoComplete="tel"
        required
        hint="Alan koduyla yaz. Moderatör seni bu numaradan arayabilir; yalnızca doğrulama için kullanılır, kamp sayfasında görünmez."
      />
      <TextAreaField
        name="note"
        label="Not"
        optional
        rows={3}
        maxLength={CLAIM_NOTE_MAX}
        defaultValue={v.note}
        errors={err("note")}
        hint="Doğrulamaya yardımcı olacak bir şey varsa yaz. Örn. “web sitemizde bu numara yazıyor”. Bağlantı yazma."
      />
      <CheckField name="consent" required errors={err("consent")}>
        Bilgilerimin doğrulama için kullanılmasını kabul ediyorum
      </CheckField>

      <SubmitButton pendingLabel="Gönderiliyor…" className="sm:w-auto sm:self-start sm:px-8">
        {updating ? "Başvurumu güncelle" : "Başvuruyu gönder"}
      </SubmitButton>
    </form>
  )
}

/** Gönderim sonrası teşekkür (bilgi formuyla aynı desen): form kısa panele dönüşür, panel görüş alanına gelir ve kısa girişle belirir. */
function SuccessPanel({ slug, message }: { slug: string; message?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "center" })
  }, [])
  return (
    <div ref={ref} role="status" className="rounded-2xl bg-secondary/60 p-6 text-center sm:p-8 animate-in fade-in-0 slide-in-from-bottom-2 duration-200 ease-out-strong">
      <CircleCheck className="mx-auto size-10 text-primary" aria-hidden="true" />
      <h2 className="mt-3 font-display text-xl font-semibold">Başvurun bize ulaştı</h2>
      <p className="mx-auto mt-2 max-w-[48ch] text-muted-foreground">{message}</p>
      <Link href={`/kamp/${slug}`} className={buttonVariants({ size: "lg", className: "mt-5" })}>
        Kamp sayfasına dön
      </Link>
    </div>
  )
}
