"use client"

import { useId } from "react"
import { X } from "lucide-react"

import { ActionForm } from "@/components/admin/action-form"
import { ConfirmDialog } from "@/components/admin/confirm-dialog"
import { CONTROL_CLASS } from "@/components/admin/form-bits"
import { approveCampsiteEditAction, rejectCampsiteEditAction } from "@/lib/actions/admin"
import { EDIT_REJECT_REASONS, EDIT_REJECT_REASON_LABEL } from "@/lib/admin-labels"

export type EditReviewChange = { field: string; label: string; from: string; to: string; overwrites: boolean }

function RejectReason() {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[0.9375rem] font-medium">
        Neden reddediliyor?
      </label>
      <select id={id} name="reason" required defaultValue="" className={CONTROL_CLASS}>
        <option value="" disabled>
          Seç…
        </option>
        {EDIT_REJECT_REASONS.map((r) => (
          <option key={r} value={r}>
            {EDIT_REJECT_REASON_LABEL[r]}
          </option>
        ))}
      </select>
    </div>
  )
}

/** Önerilen alanlar tek tek seçilebilir; işaretli olanlar kampa işlenir. */
export function CampsiteEditReview({ id, title, changes }: { id: string; title: string; changes: EditReviewChange[] }) {
  return (
    <div className="mt-4 flex flex-col gap-3">
      <ActionForm action={approveCampsiteEditAction} fields={{ id }} submitLabel={changes.length ? "Seçilenleri uygula" : "İncelendi, kapat"} className="gap-4">
        {changes.length ? (
          <fieldset>
            <legend className="mb-2 text-sm text-muted-foreground">Doğru bulmadığının işaretini kaldır.</legend>
            <ul className="divide-y overflow-hidden rounded-lg bg-muted/50">
              {changes.map((c) => (
                <li key={c.field}>
                  <label className="flex min-h-11 cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-muted">
                    <input type="checkbox" name="fields" value={c.field} defaultChecked className="mt-1 size-4 shrink-0 accent-primary" />
                    <span className="min-w-0 break-words">
                      <span className="font-medium">{c.label}:</span> <strong className="font-semibold">{c.to}</strong>
                      {c.overwrites ? <span className="block text-sm text-muted-foreground">Şu an: {c.from}</span> : null}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        ) : (
          <p className="text-sm text-muted-foreground">Alan değişikliği yok, yalnızca not yazılmış.</p>
        )}
      </ActionForm>
      <div>
        <ConfirmDialog
          triggerVariant="destructive"
          trigger={
            <>
              <X aria-hidden="true" />
              Reddet<span className="sr-only">: {title}</span>
            </>
          }
          title="Düzeltme reddedilsin mi?"
          description={`“${title}” değişmeyecek ve gönderen üyeye gerekçeyle bildirim gidecek.`}
          confirmLabel="Reddet"
          destructive
          action={rejectCampsiteEditAction}
          fields={{ id }}
        >
          <RejectReason />
        </ConfirmDialog>
      </div>
    </div>
  )
}
