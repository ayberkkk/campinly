"use client"

import { useActionState, useEffect, useId, useState } from "react"
import { Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { HiddenFields, runAction, type ConfirmAction } from "@/components/admin/form-bits"
import type { ActionState } from "@/lib/actions/types"
import { initialActionState } from "@/lib/actions/types"
import { cn } from "@/lib/utils"

export type { ConfirmAction }

export type ConfirmDialogProps = {
  /** Tetikleyici düğmenin içeriği (metin + isteğe bağlı simge). */
  trigger: React.ReactNode
  triggerVariant?: React.ComponentProps<typeof Button>["variant"]
  triggerSize?: React.ComponentProps<typeof Button>["size"]
  triggerClassName?: string
  title: string
  /** Ne olacağını cümleyle söyle: "3 şikâyet kapanacak, yorum kamp sayfasından kalkacak." */
  description: React.ReactNode
  confirmLabel: string
  pendingLabel?: string
  /** Onay düğmesi kırmızı. */
  destructive?: boolean
  /** Yalnızca gerçekten geri alınamayan işlemlerde (sil, hesabı sil, foto reddi): "Bu işlem geri alınamaz." uyarısı. */
  irreversible?: boolean
  /** Tetikleyiciyi kilitle (ör. aynı listede başka bir eylem sürüyor). */
  triggerDisabled?: boolean
  /** Eylem başarılı olunca (diyalog kapanırken) çağrılır. */
  onSuccess?: (state: ActionState) => void
  /** İşlem sürerken ve bittikten sonra kısa süre true. */
  onBusyChange?: (busy: boolean) => void
  action: ConfirmAction
  /** Forma gizli alan olarak eklenir (id, hedef türü vb.). */
  fields?: Record<string, string | string[]>
  /** Gerekçe alanı (isteğe bağlı ya da zorunlu). */
  reason?: { name?: string; label?: string; required?: boolean; minLength?: number; maxLength?: number; placeholder?: string }
  /** Doğrulama metni: yazılmadan onay düğmesi açılmaz (ör. kullanıcı adı). Sunucu yine kontrol eder. */
  typeToConfirm?: { name: string; value: string; label: string }
  /** Ek form denetimleri (seçim, süre vb.); `name` alanları forma gönderilir. */
  children?: React.ReactNode
}

function ConfirmForm({ props, close }: { props: ConfirmDialogProps; close: () => void }) {
  const { action, fields, reason, typeToConfirm, destructive, confirmLabel, pendingLabel = "İşleniyor…", children } = props
  const [state, formAction, pending] = useActionState((prev: ActionState, fd: FormData) => runAction(action, prev, fd, { onBusyChange: props.onBusyChange }), initialActionState)
  const [typed, setTyped] = useState("")
  const reasonId = useId()
  const typeId = useId()
  const errId = useId()

  useEffect(() => {
    if (state.ok) {
      props.onSuccess?.(state)
      close()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  const reasonName = reason?.name ?? "reason"
  const gate = typeToConfirm ? typed.trim().toLocaleLowerCase("tr") === typeToConfirm.value.toLocaleLowerCase("tr") : true
  const fieldErr = (k: string) => state.fieldErrors?.[k]?.join(" ")
  const topError = !state.ok && (state.message || fieldErr("_form"))

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <HiddenFields fields={fields ?? {}} />
      {children}
      {reason ? (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={reasonId} className="text-[0.9375rem] font-medium">
            {reason.label ?? "Gerekçe"}
            {reason.required ? null : <span className="font-normal text-muted-foreground"> (isteğe bağlı)</span>}
          </label>
          <Textarea
            id={reasonId}
            name={reasonName}
            required={reason.required}
            minLength={reason.minLength}
            maxLength={reason.maxLength ?? 500}
            rows={3}
            placeholder={reason.placeholder}
            defaultValue={state.values?.[reasonName] ?? ""}
            aria-invalid={fieldErr(reasonName) ? true : undefined}
            aria-describedby={fieldErr(reasonName) ? errId : undefined}
            className="min-h-20 text-base"
          />
          {fieldErr(reasonName) ? (
            <p id={errId} className="text-sm font-medium text-destructive">
              {fieldErr(reasonName)}
            </p>
          ) : null}
        </div>
      ) : null}
      {typeToConfirm ? (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={typeId} className="text-[0.9375rem] font-medium">
            {typeToConfirm.label}
          </label>
          <Input
            id={typeId}
            name={typeToConfirm.name}
            value={typed}
            onChange={(e) => setTyped(e.currentTarget.value)}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="h-11 text-base"
          />
        </div>
      ) : null}
      {topError ? (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
          {topError}
        </p>
      ) : null}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" size="lg" onClick={close}>
          Vazgeç
        </Button>
        <Button
          type="submit"
          size="lg"
          disabled={!gate}
          aria-disabled={pending || undefined}
          onClick={(e) => pending && e.preventDefault()}
          aria-busy={pending}
          className={cn("aria-disabled:cursor-not-allowed aria-disabled:opacity-50", destructive && "bg-destructive text-white hover:bg-destructive/90 focus-visible:border-destructive focus-visible:ring-destructive/30")}
        >
          {pending ? (
            <>
              <Loader2 className="animate-spin" aria-hidden="true" />
              {pendingLabel}
            </>
          ) : (
            confirmLabel
          )}
        </Button>
      </div>
    </form>
  )
}

/** Onay diyaloğu: ne olacağını söyler, isteğe bağlı gerekçe/doğrulama metni alır, sunucu eylemini çalıştırır. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button type="button" variant={props.triggerVariant ?? "outline"} size={props.triggerSize ?? "default"} className={props.triggerClassName} disabled={props.triggerDisabled} />}>
        {props.trigger}
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto p-5 sm:max-w-md">
        <DialogHeader className="gap-2">
          <DialogTitle className="font-display text-xl leading-snug font-semibold">{props.title}</DialogTitle>
          <DialogDescription className="text-[0.9375rem] leading-relaxed text-foreground/80">{props.description}</DialogDescription>
          {props.irreversible ? <p className="text-sm font-semibold text-destructive">Bu işlem geri alınamaz.</p> : null}
        </DialogHeader>
        <ConfirmForm props={props} close={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}
