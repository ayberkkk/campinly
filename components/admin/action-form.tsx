"use client"

import { useActionState, useRef } from "react"
import { Loader2 } from "lucide-react"

import { FormMessage, useFocusFirstInvalid } from "@/components/auth/form-parts"
import { HiddenFields, runAction, type ConfirmAction } from "@/components/admin/form-bits"
import { Button } from "@/components/ui/button"
import { initialActionState, type ActionState } from "@/lib/actions/types"
import { cn } from "@/lib/utils"

/**
 * Yönetim formu: sunucu eylemi + gizli alanlar + satır içi hata + başarı toast'ı. Çocuklar durumu (alan hataları, gönderilen değerler) alır.
 * Başarıda toast eylem dönüşünde çıkar; hatada ilk geçersiz alana odaklanılır.
 */
export function ActionForm({
  action,
  fields,
  submitLabel,
  pendingLabel = "Kaydediliyor…",
  variant = "default",
  className,
  children,
}: {
  action: ConfirmAction
  fields?: Record<string, string | string[]>
  submitLabel: string
  pendingLabel?: string
  variant?: React.ComponentProps<typeof Button>["variant"]
  className?: string
  children: React.ReactNode | ((state: ActionState) => React.ReactNode)
}) {
  const [state, formAction, pending] = useActionState((prev: ActionState, fd: FormData) => runAction(action, prev, fd), initialActionState)
  const ref = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(ref, state)
  return (
    <form ref={ref} action={formAction} noValidate className={cn("flex flex-col gap-5", className)}>
      <HiddenFields fields={fields ?? {}} />
      {state.ok === false ? <FormMessage state={state} /> : null}
      {typeof children === "function" ? children(state) : children}
      <Button type="submit" size="lg" variant={variant} aria-disabled={pending || undefined} onClick={(e) => pending && e.preventDefault()} aria-busy={pending} className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50 sm:w-auto sm:self-start sm:px-8">
        {pending ? (
          <>
            <Loader2 className="animate-spin" aria-hidden="true" />
            {pendingLabel}
          </>
        ) : (
          submitLabel
        )}
      </Button>
    </form>
  )
}
