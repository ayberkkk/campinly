"use client"

import { useActionState } from "react"
import { Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { HiddenFields, runAction, type ConfirmAction } from "@/components/admin/form-bits"
import { cn } from "@/lib/utils"
import { initialActionState, type ActionState } from "@/lib/actions/types"

/** Onay gerektirmeyen tek tıklık eylem (ör. fotoğrafı onayla, askıyı kaldır): sonuç `sonner` ile duyurulur. */
export function ActionButton({
  action,
  fields,
  children,
  pendingLabel = "İşleniyor…",
  variant = "outline",
  size = "default",
  className,
  disabled,
  onBusyChange,
}: {
  /** Dışarıdan kilit (ör. aynı listedeki başka bir eylem sürerken). */
  disabled?: boolean
  /** İşlem sürerken true; bittikten sonra kısa süre daha true kalır (liste kayınca yanlış tıklamayı önler). */
  onBusyChange?: (busy: boolean) => void
  action: ConfirmAction
  fields: Record<string, string | string[]>
  children: React.ReactNode
  pendingLabel?: string
  variant?: React.ComponentProps<typeof Button>["variant"]
  size?: React.ComponentProps<typeof Button>["size"]
  className?: string
}) {
  const [, formAction, pending] = useActionState((prev: ActionState, fd: FormData) => runAction(action, prev, fd, { onBusyChange, toastErrors: true }), initialActionState)
  const locked = pending || disabled
  return (
    <form action={formAction}>
      <HiddenFields fields={fields} />
      <Button
        type="submit"
        variant={variant}
        size={size}
        aria-disabled={locked || undefined}
        onClick={(e) => locked && e.preventDefault()}
        aria-busy={pending}
        className={cn("aria-disabled:cursor-not-allowed aria-disabled:opacity-50", className)}
      >
        {pending ? (
          <>
            <Loader2 className="animate-spin" aria-hidden="true" />
            {pendingLabel}
          </>
        ) : (
          children
        )}
      </Button>
    </form>
  )
}
