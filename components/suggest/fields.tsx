"use client"

import { useId } from "react"
import { Lock } from "lucide-react"

import { CONTROL_CLASS } from "@/components/admin/form-bits"
import { Textarea } from "@/components/ui/textarea"
import { CAMPSITE_FIELD_LABEL, CAMPSITE_KIND_LABEL, FEE_LABEL, CAMPSITE_TRISTATE_FIELDS } from "@/lib/admin-labels"
import { cn } from "@/lib/utils"
import { triValue } from "./tri-value"

/** Tek kilit rozeti: simge + "Kilitli"; ipucu ve ekran okuyucu metni "Elle düzeltildi, OSM ezmez". */
export function LockBadge() {
  return (
    <span title="Elle düzeltildi, OSM ezmez" className="inline-flex items-center gap-1 rounded-full bg-ember/30 px-2 py-0.5 text-xs font-semibold text-ember-foreground">
      <Lock className="size-3" aria-hidden="true" />
      Kilitli
      <span className="sr-only">: elle düzeltildi, OSM ezmez</span>
    </span>
  )
}

/** Alan etiketi; kilitliyse `LockBadge`. */
export function FieldLabel({ htmlFor, children, optional, locked }: { htmlFor?: string; children: React.ReactNode; optional?: boolean; locked?: boolean }) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.9375rem] font-medium">
      <label htmlFor={htmlFor}>
        {children}
        {optional ? <span className="font-normal text-muted-foreground"> (isteğe bağlı)</span> : null}
      </label>
      {locked ? <LockBadge /> : null}
    </span>
  )
}

function Err({ id, errors }: { id: string; errors?: string[] }) {
  return errors?.length ? (
    <p id={id} className="text-sm font-medium text-destructive">
      {errors.join(" ")}
    </p>
  ) : null
}

export function TextAreaField({ name, label, defaultValue, errors, hint, optional, maxLength, rows = 4, locked }: { name: string; label: string; defaultValue?: string; errors?: string[]; hint?: string; optional?: boolean; maxLength?: number; rows?: number; locked?: boolean }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel htmlFor={id} optional={optional} locked={locked}>
        {label}
      </FieldLabel>
      <Textarea id={id} name={name} defaultValue={defaultValue} maxLength={maxLength} rows={rows} aria-invalid={errors?.length ? true : undefined} aria-describedby={errors?.length ? `${id}-err` : undefined} className="min-h-24 text-base md:text-sm" />
      {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
      <Err id={`${id}-err`} errors={errors} />
    </div>
  )
}

export function SelectField({ name, label, defaultValue, options, errors, locked }: { name: string; label: string; defaultValue?: string; options: { value: string; label: string }[]; errors?: string[]; locked?: boolean }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel htmlFor={id} locked={locked}>
        {label}
      </FieldLabel>
      {/* key: React, eylem sonrası form sıfırlamasında select varsayılanını güncellemez; seçim kaybolmasın */}
      <select key={defaultValue} id={id} name={name} defaultValue={defaultValue} aria-invalid={errors?.length ? true : undefined} className={CONTROL_CLASS}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Err id={`${id}-err`} errors={errors} />
    </div>
  )
}

export const KIND_OPTIONS = Object.entries(CAMPSITE_KIND_LABEL).map(([value, label]) => ({ value, label }))
export const FEE_OPTIONS = Object.entries(FEE_LABEL).map(([value, label]) => ({ value, label }))

/** Üç durumlu olanak: Var / Yok / Bilinmiyor (değerler "true" | "false" | ""). */
export function TriStateField({ name, label, defaultValue, locked, words = { yes: "Var", no: "Yok", unknown: "Bilinmiyor" } }: { name: string; label: string; defaultValue: "true" | "false" | ""; locked?: boolean; words?: { yes: string; no: string; unknown: string } }) {
  const opts = [
    { v: "true", t: words.yes },
    { v: "false", t: words.no },
    { v: "", t: words.unknown },
  ]
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 flex flex-wrap items-center gap-x-2 text-[0.9375rem] font-medium">
        {label}
        {locked ? <LockBadge /> : null}
      </legend>
      <div className="inline-flex w-full overflow-hidden rounded-lg border border-input sm:w-auto">
        {opts.map((o) => (
          <label key={o.v} className="relative flex-1 cursor-pointer sm:flex-none">
            <input type="radio" name={name} value={o.v} defaultChecked={defaultValue === o.v} className="peer sr-only" />
            <span className={cn("flex min-h-11 items-center justify-center border-r px-3.5 text-[0.9375rem] font-medium transition-colors duration-150 last:border-r-0 active:bg-accent peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 peer-focus-visible:ring-inset hover:bg-accent peer-checked:hover:bg-primary")}>{o.t}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Dokuz olanak alanı, ortak ızgara. `values`: alan → boolean|null; `locked`: kilitli alan adları. */
export function AmenityGrid({ values, locked = [] }: { values: Partial<Record<string, boolean | null>>; locked?: string[] }) {
  return (
    <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {CAMPSITE_TRISTATE_FIELDS.map((f) => (
        <TriStateField key={f} name={f} label={CAMPSITE_FIELD_LABEL[f] ?? f} defaultValue={triValue(values[f])} locked={locked.includes(f)} />
      ))}
    </div>
  )
}
