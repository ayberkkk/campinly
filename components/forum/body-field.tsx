"use client"

import { useId } from "react"
import { CircleAlert } from "lucide-react"

import { Textarea } from "@/components/ui/textarea"
import { POST_BODY_MAX } from "@/lib/validation/forum"

/** Markdown destekli metin alanı: etiket, ipucu ve hata bağlantılı. */
export function BodyField({
  name = "body",
  label,
  hideLabel = false,
  defaultValue,
  errors,
  rows = 5,
  minLength,
  placeholder,
  textareaId,
  textareaRef,
}: {
  name?: string
  label: string
  hideLabel?: boolean
  defaultValue?: string
  errors?: string[]
  rows?: number
  minLength: number
  placeholder?: string
  textareaId?: string
  textareaRef?: React.Ref<HTMLTextAreaElement>
}) {
  const uid = useId()
  const id = textareaId ?? `${uid}-body`
  const hintId = `${uid}-hint`
  const errId = `${uid}-err`
  const invalid = Boolean(errors?.length)
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={hideLabel ? "sr-only" : "text-[0.9375rem] font-medium"}>
        {label}
      </label>
      <Textarea
        ref={textareaRef}
        id={id}
        name={name}
        rows={rows}
        required
        minLength={minLength}
        maxLength={POST_BODY_MAX}
        defaultValue={defaultValue}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={[hintId, invalid ? errId : null].filter(Boolean).join(" ")}
        placeholder={placeholder}
        className="min-h-28 text-base"
      />
      <p id={hintId} className="text-sm text-muted-foreground">
        Markdown destekli: **kalın**, _italik_, liste, bağlantı. Görsel eklenemez.
      </p>
      {invalid ? (
        <p id={errId} role="alert" className="flex items-start gap-1.5 text-sm font-medium text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{errors!.join(" ")}</span>
        </p>
      ) : null}
    </div>
  )
}
