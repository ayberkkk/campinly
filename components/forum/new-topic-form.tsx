"use client"

import { useActionState, useRef, useState } from "react"
import { CircleAlert, MapPin, X } from "lucide-react"

import { FormMessage, SubmitButton, TextField, fieldErrorsOf, useFocusFirstInvalid } from "@/components/auth/form-parts"
import { BodyField } from "@/components/forum/body-field"
import { PhotoField } from "@/components/forum/photo-field"
import { createTopicAction } from "@/lib/actions/forum"
import { initialActionState } from "@/lib/actions/types"
import { FIRST_POST_BODY_MIN, TOPIC_TITLE_MAX, TOPIC_TITLE_MIN } from "@/lib/validation/forum"

export function NewTopicForm({
  categories,
  defaultCategory,
  campsite,
}: {
  categories: { slug: string; name: string }[]
  defaultCategory?: string
  campsite: { slug: string; name: string } | null
}) {
  const [state, action] = useActionState(createTopicAction, initialActionState)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(formRef, state)
  const [linked, setLinked] = useState(Boolean(campsite))
  const catErrors = fieldErrorsOf(state, "categorySlug")
  const selected = state.values?.categorySlug ?? defaultCategory ?? ""

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-6">
      <FormMessage state={state} />

      <div className="flex flex-col gap-1.5">
        <label htmlFor="categorySlug" className="text-[0.9375rem] font-medium">
          Kategori
        </label>
        <select
          id="categorySlug"
          name="categorySlug"
          required
          defaultValue={selected}
          aria-invalid={catErrors ? true : undefined}
          aria-describedby={catErrors ? "categorySlug-err" : undefined}
          className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20"
        >
          <option value="" disabled>
            Kategori seç
          </option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
        {catErrors ? (
          <p id="categorySlug-err" role="alert" className="flex items-start gap-1.5 text-sm font-medium text-destructive">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{catErrors[0]}</span>
          </p>
        ) : null}
      </div>

      <TextField
        label="Başlık"
        name="title"
        required
        minLength={TOPIC_TITLE_MIN}
        maxLength={TOPIC_TITLE_MAX}
        defaultValue={state.values?.title}
        hint={`${TOPIC_TITLE_MIN}–${TOPIC_TITLE_MAX} karakter. Konuyu bir cümleyle anlat.`}
        errors={fieldErrorsOf(state, "title")}
        autoComplete="off"
      />

      <BodyField
        label="İlk iletin"
        defaultValue={state.values?.body}
        minLength={FIRST_POST_BODY_MIN}
        errors={fieldErrorsOf(state, "body")}
        rows={8}
        placeholder="Sorunu ya da deneyimini ayrıntılı yaz: nereye, ne zaman, hangi ekipmanla?"
      />

      <PhotoField errors={fieldErrorsOf(state, "photoIds")} />

      {campsite ? (
        linked ? (
          <div className="flex items-center gap-2 rounded-xl bg-accent/60 p-3">
            <input type="hidden" name="campsiteSlug" value={campsite.slug} />
            <MapPin className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <p className="min-w-0 flex-1 text-[0.9375rem]">
              Konu şu kamp alanına bağlanacak: <span className="font-semibold">{campsite.name}</span>
            </p>
            <button
              type="button"
              onClick={() => setLinked(false)}
              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary underline-offset-4 outline-none transition-transform duration-150 ease-out-strong hover:underline active:scale-[0.97] focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <X className="size-4" aria-hidden="true" />
              Bağlantıyı kaldır
            </button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Konu bir kamp alanına bağlanmayacak.{" "}
            <button type="button" onClick={() => setLinked(true)} className="prose-link inline-flex min-h-11 items-center">
              {campsite.name} alanına bağla
            </button>
          </p>
        )
      ) : null}

      <SubmitButton pendingLabel="Yayınlanıyor…" className="sm:w-auto">
        Konuyu aç
      </SubmitButton>
    </form>
  )
}
