"use client"

import { useActionState, useId, useRef } from "react"
import { Check } from "lucide-react"

import { FormMessage, SubmitButton, TextField, fieldErrorsOf, useFocusFirstInvalid } from "@/components/auth/form-parts"
import { Textarea } from "@/components/ui/textarea"
import { updateProfileAction } from "@/lib/actions/profile"
import { initialActionState } from "@/lib/actions/types"
import { BIO_MAX, DISPLAY_NAME_MAX as NAME_MAX, DISPLAY_NAME_MIN as NAME_MIN, EQUIPMENT_LABEL, EQUIPMENT_VALUES } from "@/lib/validation/profile"
import { cn } from "@/lib/utils"


export type ProfileFormValues = { username: string; displayName: string; bio: string; equipment: string[] }

export function ProfileForm({ initial }: { initial: ProfileFormValues }) {
  const [state, action] = useActionState(updateProfileAction, initialActionState)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(formRef, state)
  const bioId = useId()
  const bioErrId = `${bioId}-err`
  const bioHintId = `${bioId}-hint`
  const bioErrors = fieldErrorsOf(state, "bio")
  const picked = state.values?.equipment !== undefined ? state.values.equipment.split(",") : initial.equipment

  // React başarılı eylemden sonra formu ilk değerlere sıfırlar; onReset kaydedilen seçimi ekranda tutar
  return (
    <form ref={formRef} action={action} onReset={(e) => e.preventDefault()} className="flex flex-col gap-5">
      <TextField
        label="Görünen ad"
        name="displayName"
        required
        minLength={NAME_MIN}
        maxLength={NAME_MAX}
        defaultValue={state.values?.displayName ?? initial.displayName}
        hint={`${NAME_MIN}–${NAME_MAX} karakter. Yorumlarında ve forumda bu ad görünür.`}
        errors={fieldErrorsOf(state, "displayName")}
        autoComplete="nickname"
      />

      <div className="flex flex-col gap-1.5">
        <label htmlFor={bioId} className="text-[0.9375rem] font-medium">
          Hakkında <span className="font-normal text-muted-foreground">(isteğe bağlı)</span>
        </label>
        <Textarea
          id={bioId}
          name="bio"
          rows={4}
          maxLength={BIO_MAX}
          defaultValue={state.values?.bio ?? initial.bio}
          aria-invalid={bioErrors ? true : undefined}
          aria-describedby={[bioHintId, bioErrors ? bioErrId : null].filter(Boolean).join(" ")}
          className="min-h-24 bg-card px-3 md:text-[0.9375rem]"
        />
        <p id={bioHintId} className="text-sm text-muted-foreground">
          En fazla {BIO_MAX} karakter. Nasıl kamp yaptığını kısaca anlat.
        </p>
        {bioErrors ? (
          <p id={bioErrId} role="alert" className="text-sm font-medium text-destructive">
            {bioErrors.join(" ")}
          </p>
        ) : null}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-[0.9375rem] font-medium">Ekipmanın</legend>
        <p className="text-sm text-muted-foreground">Profilinde görünür. İstediğin kadarını seç.</p>
        <div className="mt-1 flex flex-wrap gap-2">
          {EQUIPMENT_VALUES.map((v) => (
            <label
              key={v}
              className={cn(
                "inline-flex min-h-11 cursor-pointer items-center rounded-full bg-card px-4 text-[0.9375rem] [transition-property:color,background-color,border-color,transform,translate,scale] duration-150 ease-out-strong active:scale-[0.97]",
                "hover:bg-accent has-[:checked]:bg-primary has-[:checked]:font-medium has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"
              )}
            >
              <input type="checkbox" name="equipment" value={v} defaultChecked={picked.includes(v)} className="peer sr-only" />
              <Check aria-hidden="true" className="mr-1.5 hidden size-4 peer-checked:block" />
              {EQUIPMENT_LABEL[v]}
            </label>
          ))}
        </div>
      </fieldset>

      <p className="text-sm text-muted-foreground">
        Kullanıcı adın <span className="font-medium text-foreground">@{initial.username}</span> ve değiştirilemez.
      </p>

      <SubmitButton pendingLabel="Kaydediliyor…" className="sm:w-auto sm:self-start">
        Profili kaydet
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  )
}
