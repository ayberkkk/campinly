"use client"

import { useActionState, useRef, useState } from "react"

import { FormMessage, SubmitButton, fieldErrorsOf, useFocusFirstInvalid } from "@/components/auth/form-parts"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { deleteReviewAction, saveReviewAction } from "@/lib/actions/reviews"
import { initialActionState } from "@/lib/actions/types"
import type { OwnReview } from "@/lib/services/reviews"
import { BODY_MAX, BODY_MIN, STAY_TYPE_LABEL, STAY_TYPES, SUB_RATINGS } from "@/lib/validation/review"
import { cn } from "@/lib/utils"

const SCALE = ["Kötü", "Zayıf", "Orta", "İyi", "Harika"]

function Stars({
  name,
  legend,
  defaultValue,
  errors,
  optional = false,
  small = false,
}: {
  name: string
  legend: string
  defaultValue?: string
  errors?: string[]
  optional?: boolean
  small?: boolean
}) {
  const invalid = Boolean(errors?.length)
  const values = optional ? ["", "1", "2", "3", "4", "5"] : ["1", "2", "3", "4", "5"]
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={invalid ? `${name}-err` : undefined}>
      <legend className={cn("font-medium", small ? "text-[0.9375rem]" : "text-base")}>
        {legend}
        {optional ? <span className="ml-1.5 font-normal text-muted-foreground">(isteğe bağlı)</span> : null}
      </legend>
      <div className={cn("flex flex-wrap", small ? "gap-1" : "gap-1.5")}>
        {values.map((v, i) => (
          <label key={v || "none"} className="relative">
            <input
              type="radio"
              name={name}
              value={v}
              defaultChecked={v === (defaultValue ?? (optional ? "" : undefined))}
              required={!optional}
              aria-invalid={invalid && i === 0 ? true : undefined}
              className="peer sr-only"
            />
            <span
              className={cn(
                "flex cursor-pointer items-center justify-center rounded-lg border bg-card font-semibold transition-[background-color,border-color,color,transform,translate,scale] duration-150 ease-out-strong select-none active:scale-[0.97] peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 peer-aria-invalid:border-destructive hover:bg-accent peer-checked:hover:bg-primary",
                small ? "h-11 min-w-10 px-2.5 text-[0.9375rem]" : "h-12 min-w-12 px-3.5 text-lg"
              )}
            >
              {v === "" ? "Boş" : v}
              <span className="sr-only">{v === "" ? " bilmiyorum, puanlamıyorum" : ` puan, ${SCALE[Number(v) - 1]}`}</span>
            </span>
          </label>
        ))}
      </div>
      {!small ? <p className="text-sm text-muted-foreground">1 kötü, 5 harika.</p> : null}
      {invalid ? (
        <p id={`${name}-err`} role="alert" className="text-sm font-medium text-destructive">
          {errors![0]}
        </p>
      ) : null}
    </fieldset>
  )
}

function thisMonth() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

export function ReviewForm({
  slug,
  own,
  initial,
}: {
  slug: string
  own: OwnReview | null
  /** Hızlı puan kutusundan taşınan seçimler (URL sorgusu); yalnızca yeni yorumda. Geçersiz değer hiçbir alanı seçmez. */
  initial?: Record<string, string | string[] | undefined>
}) {
  const [state, action] = useActionState(saveReviewAction, initialActionState)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(formRef, state)
  const v = state.values
  const pick = (k: string, fallback?: string | number | null) => {
    const carried = own ? undefined : initial?.[k]
    return v?.[k] ?? (fallback == null ? (typeof carried === "string" ? carried : undefined) : String(fallback))
  }
  // Yazılı yorum boş metne çevrilemez (sunucu da reddeder).
  const hasText = Boolean(own?.body)
  const [len, setLen] = useState((pick("body", own?.body) ?? "").length)

  const bodyErrors = fieldErrorsOf(state, "body")
  return (
    <form ref={formRef} action={action} className="flex flex-col gap-7">
      <input type="hidden" name="slug" value={slug} />
      <FormMessage state={state} />

      <Stars name="overall" legend="Genel puanın" defaultValue={pick("overall", own?.overall)} errors={fieldErrorsOf(state, "overall")} />

      <details className="group rounded-xl border p-4" open={SUB_RATINGS.some((s) => pick(s.key, own?.[s.key]))}>
        <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-x-3 gap-y-0.5 py-1 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
          Ayrıntılı puanla
          <span className="text-sm font-normal text-muted-foreground">Temizlik, sessizlik, güvenlik, manzara, ulaşım</span>
        </summary>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          {SUB_RATINGS.map((s) => (
            <Stars key={s.key} name={s.key} legend={s.label} optional small defaultValue={pick(s.key, own?.[s.key])} errors={fieldErrorsOf(state, s.key)} />
          ))}
        </div>
      </details>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="visitedOn" className="text-[0.9375rem] font-medium">
            Ne zaman gittin?
          </label>
          <input
            id="visitedOn"
            type="month"
            name="visitedOn"
            required
            max={thisMonth()}
            defaultValue={pick("visitedOn", own?.visitedMonth)}
            aria-invalid={fieldErrorsOf(state, "visitedOn") ? true : undefined}
            className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          {fieldErrorsOf(state, "visitedOn") ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {fieldErrorsOf(state, "visitedOn")![0]}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="stayType" className="text-[0.9375rem] font-medium">
            Nasıl kaldın?
          </label>
          <select
            id="stayType"
            name="stayType"
            required
            defaultValue={pick("stayType", own?.stayType) ?? ""}
            aria-invalid={fieldErrorsOf(state, "stayType") ? true : undefined}
            className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="" disabled>
              Seç
            </option>
            {STAY_TYPES.map((t) => (
              <option key={t} value={t}>
                {STAY_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
          {fieldErrorsOf(state, "stayType") ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {fieldErrorsOf(state, "stayType")![0]}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="body" className="text-[0.9375rem] font-medium">
          Deneyimini anlat {hasText ? null : <span className="font-normal text-muted-foreground">(isteğe bağlı)</span>}
        </label>
        <Textarea
          id="body"
          name="body"
          rows={7}
          required={hasText}
          minLength={BODY_MIN}
          maxLength={BODY_MAX}
          defaultValue={pick("body", own?.body)}
          onChange={(e) => setLen(e.currentTarget.value.length)}
          aria-invalid={bodyErrors ? true : undefined}
          aria-describedby="body-hint"
          placeholder="Zemin, gürültü, tuvalet ve duş durumu, ulaşım, ücret… Bir sonraki kampçının bilmek isteyeceği ne varsa."
          className="min-h-40 text-base"
        />
        <p id="body-hint" className="flex justify-between gap-3 text-sm text-muted-foreground">
          <span>{hasText ? `En az ${BODY_MIN} karakter.` : `Boş bırakırsan yalnızca puanın görünür. Yazarsan en az ${BODY_MIN} karakter.`} Kişisel bilgi (telefon, plaka) yazma.</span>
          <span className="tabular-nums">
            {len}/{BODY_MAX}
          </span>
        </p>
        {bodyErrors ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {bodyErrors[0]}
          </p>
        ) : null}
      </div>

      <SubmitButton pendingLabel="Kaydediliyor…">{own ? "Değişiklikleri kaydet" : "Yayınla"}</SubmitButton>
    </form>
  )
}

export function DeleteReviewForm({ slug }: { slug: string }) {
  const [state, action] = useActionState(deleteReviewAction, initialActionState)
  return (
    <details className="rounded-xl border border-dashed p-4">
      <summary className="flex min-h-11 cursor-pointer list-none items-center font-medium text-destructive outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        Yorumumu sil
      </summary>
      <form action={action} className="mt-3 flex flex-col gap-3">
        <input type="hidden" name="slug" value={slug} />
        <FormMessage state={state} />
        <p className="text-muted-foreground">Yorumun ve puanın kampın ortalamasından çıkarılır. Bunu geri alamazsın.</p>
        <Button type="submit" variant="destructive" size="lg" className="w-full sm:w-auto">
          Evet, yorumumu sil
        </Button>
      </form>
    </details>
  )
}
