"use client"

import { useId } from "react"
import { BadgeCheck, Store, X } from "lucide-react"

import { ConfirmDialog } from "@/components/admin/confirm-dialog"
import { CONTROL_CLASS } from "@/components/admin/form-bits"
import { approveClaimAction, rejectClaimAction, revokeClaimAction } from "@/lib/actions/admin"
import { CLAIM_REJECT_REASONS, CLAIM_REJECT_REASON_LABEL } from "@/lib/admin-labels"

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
        {CLAIM_REJECT_REASONS.map((r) => (
          <option key={r} value={r}>
            {CLAIM_REJECT_REASON_LABEL[r]}
          </option>
        ))}
      </select>
      <p className="text-sm text-muted-foreground">Gerekçe başvurana bildirim olarak gider.</p>
    </div>
  )
}

/** Bekleyen başvuru: onay (kampın sahipliğini verir; onay diyaloğu ister) ve gerekçeli red. */
export function PendingClaimActions({ id, title }: { id: string; title: string }) {
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      <ConfirmDialog
        triggerVariant="default"
        triggerSize="lg"
        trigger={
          <>
            <BadgeCheck aria-hidden="true" />
            Onayla<span className="sr-only">: {title}</span>
          </>
        }
        title="İşletmeci olarak onaylansın mı?"
        description={`Başvuran “${title}” kampının işletmecisi olur: bilgiyi moderasyon beklemeden güncelleyebilir, sayfada “Doğrulanmış işletme” işareti görünür. Aynı kamp için bekleyen diğer başvurular reddedilir. Onaylamadan önce telefonla ya da kaynaktan doğruladığından emin ol.`}
        confirmLabel="Onayla"
        pendingLabel="Onaylanıyor…"
        action={approveClaimAction}
        fields={{ id }}
      />
      <ConfirmDialog
        triggerVariant="destructive"
        triggerSize="lg"
        trigger={
          <>
            <X aria-hidden="true" />
            Reddet<span className="sr-only">: {title}</span>
          </>
        }
        title="Başvuru reddedilsin mi?"
        description={`“${title}” kampının sahipliği verilmeyecek ve başvurana gerekçeyle bildirim gidecek.`}
        confirmLabel="Reddet"
        destructive
        action={rejectClaimAction}
        fields={{ id }}
      >
        <RejectReason />
      </ConfirmDialog>
    </div>
  )
}

/** Onaylı sahiplik: yalnızca yönetici kaldırır. */
export function RevokeClaimAction({ id, title }: { id: string; title: string }) {
  return (
    <div className="mt-4">
      <ConfirmDialog
        triggerVariant="outline"
        triggerSize="lg"
        trigger={
          <>
            <Store aria-hidden="true" />
            Sahipliği kaldır<span className="sr-only">: {title}</span>
          </>
        }
        title="Sahiplik kaldırılsın mı?"
        description={`“${title}” kampının işletmecisi artık bilgiyi kendi başına güncelleyemez ve “Doğrulanmış işletme” işareti kalkar. Kamp başvuruya yeniden açılır. Üyeye bildirim gitmez.`}
        confirmLabel="Sahipliği kaldır"
        pendingLabel="Kaldırılıyor…"
        destructive
        action={revokeClaimAction}
        fields={{ id }}
      />
    </div>
  )
}
