"use client"

import { EyeOff, OctagonAlert, ShieldAlert, Trash2, X, CircleCheck, Undo2 } from "lucide-react"

import { ConfirmDialog } from "@/components/admin/confirm-dialog"
import { DurationSelect } from "@/components/admin/form-bits"
import { dismissReportsAction, moderateContentAction, resolveReportsAction, suspendUserAction, warnUserAction } from "@/lib/actions/admin"
import type { AdminReportTarget } from "@/lib/admin-labels"

const CONTENT_TARGETS = ["REVIEW", "REVIEW_REPLY", "FORUM_TOPIC", "FORUM_POST", "PHOTO"] as const

type Props = {
  targetType: AdminReportTarget
  targetId: string
  status: "OPEN" | "RESOLVED" | "DISMISSED"
  state: "PUBLISHED" | "HIDDEN" | "DELETED" | "PENDING" | "MISSING"
  reportCount: number
  typeLabel: string
  author: { id: string; username: string } | null
  can: { hide: boolean; restore: boolean; delete: boolean; warnAuthor: boolean; suspendAuthor: boolean }
}

const sentence = (n: number) => (n === 1 ? "1 şikâyet" : `${n} şikâyet`)

/** Şikâyet grubunun eylemleri; hepsi onay diyaloğundan geçer. Görünürlük: servisin yetki bayrakları + içeriğin durumu. */
export function ReportActions({ targetType, targetId, status, state, reportCount, typeLabel, author, can }: Props) {
  const isContent = (CONTENT_TARGETS as readonly string[]).includes(targetType)
  const open = status === "OPEN"
  const noun = typeLabel.toLocaleLowerCase("tr")
  const target = { targetType, targetId }
  const btn = { triggerVariant: "outline" as const, triggerSize: "sm" as const, triggerClassName: "min-h-11 sm:min-h-9" }
  const reason = { label: "Gerekçe", maxLength: 500, placeholder: "Denetim kaydında görünür; üyeye gösterilmez." }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {isContent && state === "PUBLISHED" && can.hide ? (
        <ConfirmDialog
          {...btn}
          trigger={<><EyeOff aria-hidden="true" />Gizle</>}
          title={`${typeLabel} gizlensin mi?`}
          description={`${open ? `${sentence(reportCount)} kapanacak, ` : ""}${noun} sitede görünmez olacak. Sonradan yeniden yayınlayabilirsin.`}
          confirmLabel="Gizle"
          action={moderateContentAction}
          fields={{ ...target, op: "hide" }}
          reason={reason}
        />
      ) : null}
      {isContent && state === "HIDDEN" && can.restore ? (
        <ConfirmDialog
          {...btn}
          trigger={<><Undo2 aria-hidden="true" />Yeniden yayınla</>}
          title={`${typeLabel} yeniden yayınlansın mı?`}
          description={`${typeLabel} yeniden sitede görünür olacak; sayaçlar güncellenecek.`}
          confirmLabel="Yeniden yayınla"
          action={moderateContentAction}
          fields={{ ...target, op: "restore" }}
          reason={reason}
        />
      ) : null}
      {isContent && (state === "PUBLISHED" || state === "HIDDEN") && can.delete ? (
        <ConfirmDialog
          {...btn}
          triggerVariant="destructive"
          trigger={<><Trash2 aria-hidden="true" />Sil</>}
          title={`${typeLabel} silinsin mi?`}
          description={`${open ? `${sentence(reportCount)} kapanacak, ` : ""}${noun} kalıcı olarak kaldırılacak.`}
          confirmLabel="Sil"
          destructive
          irreversible
          action={moderateContentAction}
          fields={{ ...target, op: "delete" }}
          reason={reason}
        />
      ) : null}
      {open ? (
        <ConfirmDialog
          {...btn}
          trigger={<><X aria-hidden="true" />Reddet</>}
          title="Şikâyetler reddedilsin mi?"
          description={`${sentence(reportCount)} reddedilecek; ${isContent && state !== "MISSING" ? `${noun} olduğu gibi kalacak` : "başka bir işlem yapılmayacak"}.`}
          confirmLabel="Reddet"
          action={dismissReportsAction}
          fields={target}
          reason={reason}
        />
      ) : null}
      {open && (!isContent || state === "MISSING") ? (
        <ConfirmDialog
          {...btn}
          trigger={<><CircleCheck aria-hidden="true" />Çözüldü olarak kapat</>}
          title="Şikâyetler kapatılsın mı?"
          description={`${sentence(reportCount)} “çözüldü” olarak kapanacak. ${state === "MISSING" ? "İçerik artık bulunamıyor." : "Bu türde içerik üzerinde işlem yapılmaz; gerekirse üyeyi uyar ya da askıya al."}`}
          confirmLabel="Çözüldü olarak kapat"
          action={resolveReportsAction}
          fields={target}
          reason={reason}
        />
      ) : null}
      {author && can.warnAuthor ? (
        <ConfirmDialog
          {...btn}
          trigger={<><ShieldAlert aria-hidden="true" />Yazarı uyar</>}
          title={`@${author.username} uyarılsın mı?`}
          description="Üyeye site içi bildirim ve e-posta gider; mesajı moderatör kimliği olmadan görür."
          confirmLabel="Uyarıyı gönder"
          action={warnUserAction}
          fields={{ userId: author.id }}
          reason={{ name: "message", label: "Uyarı mesajı", required: true, minLength: 10, maxLength: 500, placeholder: "Ne yanlıştı, ne yapmasını bekliyorsun? (10-500 karakter)" }}
        />
      ) : null}
      {author && can.suspendAuthor ? (
        <ConfirmDialog
          {...btn}
          triggerVariant="destructive"
          trigger={<><OctagonAlert aria-hidden="true" />Yazarı askıya al</>}
          title={`@${author.username} askıya alınsın mı?`}
          description="Üye süre boyunca yazamaz (okuma ve hesap ayarları açık kalır). Süre ve gerekçe e-postayla bildirilir."
          confirmLabel="Askıya al"
          destructive
          action={suspendUserAction}
          fields={{ userId: author.id }}
          reason={{ label: "Gerekçe (üyeye de gösterilir)", required: true, minLength: 5, maxLength: 500 }}
        >
          <DurationSelect />
        </ConfirmDialog>
      ) : null}
    </div>
  )
}
