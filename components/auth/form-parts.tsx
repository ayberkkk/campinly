"use client"

import { useEffect, useId, useRef, useState, type ComponentProps, type RefObject } from "react"
import { useFormStatus } from "react-dom"
import { CircleAlert, CircleCheck, Eye, EyeOff, Loader2 } from "lucide-react"

import type { ActionState } from "@/lib/actions/types"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/** Sunucu doğrulaması başarısız olunca ilk hatalı alana odaklan (klavye ve ekran okuyucu için). */
export function useFocusFirstInvalid(formRef: RefObject<HTMLFormElement | null>, state: ActionState) {
  useEffect(() => {
    if (!state.fieldErrors || Object.keys(state.fieldErrors).length === 0) return
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [state, formRef])
}

type TextFieldProps = Omit<ComponentProps<typeof Input>, "id"> & {
  label: React.ReactNode
  name: string
  errors?: string[]
  hint?: string
  /** Zorunlu olmayan alanlarda etiketin yanına "(isteğe bağlı)" ekler. */
  optional?: boolean
}

export function TextField({ label, name, errors, hint, optional, type, className, ...input }: TextFieldProps) {
  const id = useId()
  const hintId = `${id}-hint`
  const errId = `${id}-err`
  const invalid = Boolean(errors?.length)
  const [shown, setShown] = useState(false)
  const isPassword = type === "password"

  const describedBy = [hint ? hintId : null, invalid ? errId : null].filter(Boolean).join(" ") || undefined

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-[0.9375rem]">
        {label}
        {optional ? <span className="font-normal text-muted-foreground">(isteğe bağlı)</span> : null}
      </Label>
      <div className="relative">
        <Input
          id={id}
          name={name}
          type={isPassword && shown ? "text" : type}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(isPassword && "pr-12", className)}
          {...input}
        />
        {isPassword ? (
          <button
            type="button"
            onClick={() => setShown((s) => !s)}
            aria-label={shown ? "Şifreyi gizle" : "Şifreyi göster"}
            aria-pressed={shown}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-90 [transition-property:color,transform,translate,scale] duration-150 ease-out-strong"
          >
            {shown ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
          </button>
        ) : null}
      </div>
      {hint ? (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {invalid ? (
        <p id={errId} className="flex items-start gap-1.5 text-sm font-medium text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{errors!.join(" ")}</span>
        </p>
      ) : null}
    </div>
  )
}

/** Onay kutusu satırı: tüm satır dokunma alanı, doğal checkbox (tarayıcı doğrulaması + form gönderimi çalışır). */
export function CheckField({
  name,
  errors,
  children,
  hint,
  defaultChecked,
  required,
}: {
  name: string
  errors?: string[]
  children: React.ReactNode
  hint?: string
  defaultChecked?: boolean
  required?: boolean
}) {
  const id = useId()
  const errId = `${id}-err`
  const hintId = `${id}-hint`
  const textId = `${id}-text`
  const invalid = Boolean(errors?.length)
  const describedBy = [hint ? hintId : null, invalid ? errId : null].filter(Boolean).join(" ") || undefined
  return (
    <div className="flex flex-col gap-1">
      <label
        htmlFor={id}
        className={cn(
          "flex cursor-pointer items-start gap-3 rounded-lg border bg-card p-3 text-[0.9375rem] leading-snug transition-colors hover:bg-accent/40 has-[:checked]:border-primary/40 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
          invalid && "border-destructive"
        )}
      >
        <input
          id={id}
          type="checkbox"
          name={name}
          value="on"
          defaultChecked={defaultChecked}
          required={required}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          // Erişilebilir ad açıkça etiket metni (value="on" ad olarak okunmasın)
          aria-labelledby={textId}
          className="mt-0.5 size-5 shrink-0 cursor-pointer outline-none"
        />
        <span id={textId}>{children}</span>
      </label>
      {hint ? (
        <p id={hintId} className="px-1 text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {invalid ? (
        <p id={errId} className="flex items-start gap-1.5 px-1 text-sm font-medium text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{errors!.join(" ")}</span>
        </p>
      ) : null}
    </div>
  )
}

/** Sunucudan gelen genel mesaj. Başarı: role=status, hata: role=alert. */
export function FormMessage({ state, className }: { state: ActionState; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  // Uzun formlarda mesaj ekran dışında kalmasın (düğme aşağıda, mesaj yukarıda olabilir)
  useEffect(() => {
    if (state.message) ref.current?.scrollIntoView({ block: "nearest" })
  }, [state])
  if (!state.message) return null
  const ok = state.ok === true
  const Icon = ok ? CircleCheck : CircleAlert
  return (
    <div
      ref={ref}
      role={ok ? "status" : "alert"}
      className={cn(
        "flex scroll-mt-24 scroll-mb-24 items-start gap-2.5 rounded-lg border px-3.5 py-3 text-[0.9375rem] leading-snug animate-in fade-in-0 slide-in-from-top-1 duration-200 ease-out-strong",
        ok ? "border-primary/30 bg-primary/10 text-foreground" : "border-destructive/40 bg-destructive/10 text-foreground",
        className
      )}
    >
      <Icon className={cn("mt-0.5 size-5 shrink-0", ok ? "text-primary" : "text-destructive")} aria-hidden="true" />
      <p>{state.message}</p>
    </div>
  )
}

/** Düz bilgi/başarı kutusu (sunucu durumundan bağımsız, ör. ?sifirlandi=1). */
export function Notice({
  tone = "info",
  children,
  className,
}: {
  tone?: "info" | "success" | "error"
  children: React.ReactNode
  className?: string
}) {
  const Icon = tone === "error" ? CircleAlert : CircleCheck
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-[0.9375rem] leading-snug",
        tone === "error" ? "border-destructive/40 bg-destructive/10" : "border-primary/30 bg-primary/10",
        className
      )}
    >
      <Icon className={cn("mt-0.5 size-5 shrink-0", tone === "error" ? "text-destructive" : "text-primary")} aria-hidden="true" />
      <div>{children}</div>
    </div>
  )
}

export function SubmitButton({
  children,
  pendingLabel,
  variant = "default",
  className,
  disabled,
}: {
  children: React.ReactNode
  pendingLabel: string
  disabled?: boolean
  variant?: ComponentProps<typeof Button>["variant"]
  className?: string
}) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" size="lg" variant={variant} disabled={pending || disabled} aria-busy={pending} className={cn("w-full", className)}>
      {pending ? (
        <>
          <Loader2 className="animate-spin" aria-hidden="true" />
          {pendingLabel}
        </>
      ) : (
        children
      )}
    </Button>
  )
}

export function fieldErrorsOf(state: ActionState, name: string) {
  return state.fieldErrors?.[name]
}
