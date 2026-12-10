"use client"

import { useState } from "react"
import { Eye, EyeOff, Lock, LockOpen } from "lucide-react"

import { ActionButton } from "@/components/admin/action-button"
import { ActionForm } from "@/components/admin/action-form"
import { ConfirmDialog } from "@/components/admin/confirm-dialog"
import { setCampsiteStatusAction, setCoverAction, unlockFieldAction } from "@/lib/actions/admin"
import { CAMPSITE_FIELD_LABEL } from "@/lib/admin-labels"
import { cn } from "@/lib/utils"

/** Durum eylemleri: yalnızca yayındaki gizlenir, yalnızca gizli yayınlanır. */
export function StatusActions({ id, status, name }: { id: string; status: string; name: string }) {
  if (status === "PUBLISHED")
    return (
      <ConfirmDialog
        triggerVariant="outline"
        trigger={<><EyeOff aria-hidden="true" />Gizle</>}
        title="Kamp alanı gizlensin mi?"
        description={`“${name}” harita, liste ve aramadan kalkacak, detay sayfası 404 verecek. Yorumlar ve fotoğraflar silinmez; yeniden yayınlayabilirsin.`}
        confirmLabel="Gizle"
        action={setCampsiteStatusAction}
        fields={{ id, status: "HIDDEN" }}
      />
    )
  if (status === "HIDDEN")
    return (
      <ActionButton action={setCampsiteStatusAction} fields={{ id, status: "PUBLISHED" }} variant="default">
        <Eye aria-hidden="true" />
        Yayınla
      </ActionButton>
    )
  return null
}

/** Kilitli alanlar: ayrı formlar (düzenleme formunun dışında); kilidi açılan alanı OSM bir sonraki içe aktarmada günceller. */
export function LockedFields({ id, fields }: { id: string; fields: string[] }) {
  if (fields.length === 0) return <p className="text-sm text-muted-foreground">Kilitli alan yok. Düzenlediğin alanlar otomatik kilitlenir.</p>
  return (
    <ul className="flex flex-col gap-2">
      {fields.map((f) => (
        <li key={f} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="flex items-center gap-1.5 text-[0.9375rem] font-medium">
            <Lock className="size-4 text-muted-foreground" aria-hidden="true" />
            {CAMPSITE_FIELD_LABEL[f] ?? f}
          </span>
          <ActionButton action={unlockFieldAction} fields={{ id, field: f }} size="sm" className="ml-auto min-h-11 sm:min-h-9">
            <LockOpen aria-hidden="true" />
            Kilidi aç<span className="sr-only">: {CAMPSITE_FIELD_LABEL[f] ?? f}</span>
          </ActionButton>
        </li>
      ))}
    </ul>
  )
}

/** Kapak: kampın yayındaki fotoğraflarından seç ya da otomatik (en yeni üye fotoğrafı). */
export function CoverPicker({ id, current, photos }: { id: string; current: string | null; photos: { id: string; thumbUrl: string; caption: string | null }[] }) {
  const [sel, setSel] = useState(current ?? "")
  return (
    <ActionForm action={setCoverAction} fields={{ id, photoId: sel }} submitLabel="Kapağı kaydet" className="gap-3">
      <fieldset>
        <legend className="sr-only">Kapak fotoğrafı</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-3">
          <label className={cn("relative flex min-h-20 cursor-pointer items-center justify-center rounded-lg border p-2 text-center text-sm font-medium has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50", sel === "" && "border-primary bg-accent")}>
            <input type="radio" name="cover" checked={sel === ""} onChange={() => setSel("")} className="sr-only" />
            Otomatik
          </label>
          {photos.map((p) => (
            <label key={p.id} className={cn("relative block cursor-pointer overflow-hidden rounded-lg border has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50", sel === p.id && "border-primary ring-2 ring-primary/40")}>
              <input type="radio" name="cover" checked={sel === p.id} onChange={() => setSel(p.id)} className="sr-only" />
              {/* eslint-disable-next-line @next/next/no-img-element -- yönetim önizlemesi */}
              <img src={p.thumbUrl} alt={p.caption ?? "Kamp fotoğrafı"} loading="lazy" className="aspect-square w-full object-cover" />
            </label>
          ))}
        </div>
      </fieldset>
    </ActionForm>
  )
}
