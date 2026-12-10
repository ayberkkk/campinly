"use client"

import Link from "next/link"
import { createContext, useContext, useId, useState } from "react"
import { CircleCheck, MapPin, Pencil, X } from "lucide-react"

import { ActionButton } from "@/components/admin/action-button"
import { ConfirmDialog } from "@/components/admin/confirm-dialog"
import { CONTROL_CLASS } from "@/components/admin/form-bits"
import { buttonVariants } from "@/components/ui/button"
import { LocationPicker } from "@/components/suggest/location-picker"
import { approveSuggestionAction, rejectSuggestionAction } from "@/lib/actions/admin"
import { SUGGESTION_REJECT_REASONS, SUGGESTION_REJECT_REASON_LABEL, type SuggestionRejectReason } from "@/lib/admin-labels"

type Ctx = { busy: boolean; setBusy: (b: boolean) => void; openMap: string | null; setOpenMap: (id: string | null) => void }
const Shared = createContext<Ctx>({ busy: false, setBusy: () => undefined, openMap: null, setOpenMap: () => undefined })

/** Kuyruk için ortak durum: işlem sürerken (ve hemen sonra) tüm eylemler kilitli, aynı anda tek açık harita. */
export function SuggestionList({ children }: { children: React.ReactNode }) {
  const [busy, setBusy] = useState(false)
  const [openMap, setOpenMap] = useState<string | null>(null)
  return (
    <Shared.Provider value={{ busy, setBusy, openMap, setOpenMap }}>
      <ul className="flex flex-col gap-4">{children}</ul>
    </Shared.Provider>
  )
}

function RejectFields({ nearby }: { nearby: { id: string; name: string }[] }) {
  const reasonId = useId()
  const dupId = useId()
  const [reason, setReason] = useState<SuggestionRejectReason | "">("")
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={reasonId} className="text-[0.9375rem] font-medium">
          Neden reddediliyor?
        </label>
        <select id={reasonId} name="reason" required value={reason} onChange={(e) => setReason(e.currentTarget.value as SuggestionRejectReason)} className={CONTROL_CLASS}>
          <option value="" disabled>
            Seç…
          </option>
          {SUGGESTION_REJECT_REASONS.map((r) => (
            <option key={r} value={r}>
              {SUGGESTION_REJECT_REASON_LABEL[r]}
            </option>
          ))}
        </select>
        <p className="text-sm text-muted-foreground">Gerekçe öneren üyeye bildirim olarak gider.</p>
      </div>
      {reason === "DUPLICATE" && nearby.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={dupId} className="text-[0.9375rem] font-medium">
            Hangi kamp zaten var? <span className="font-normal text-muted-foreground">(isteğe bağlı)</span>
          </label>
          <select id={dupId} name="duplicateOfId" defaultValue="" className={CONTROL_CLASS}>
            <option value="">Seçme</option>
            {nearby.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </select>
          <p className="text-sm text-muted-foreground">Seçersen üyenin bildirimi o kampa bağlanır.</p>
        </div>
      ) : null}
    </>
  )
}

export function SuggestionActions({ id, name, nearby }: { id: string; name: string; nearby: { id: string; name: string }[] }) {
  const { busy, setBusy } = useContext(Shared)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ActionButton action={approveSuggestionAction} fields={{ id }} variant="default" size="sm" disabled={busy} onBusyChange={setBusy} className="min-h-11 sm:min-h-9">
        <CircleCheck aria-hidden="true" />
        Onayla<span className="sr-only">: {name}</span>
      </ActionButton>
      <Link href={`/admin/kamplar/${id}`} className={buttonVariants({ variant: "outline", size: "sm", className: "min-h-11 sm:min-h-9" })}>
        <Pencil aria-hidden="true" />
        Düzenle<span className="sr-only">: {name}</span>
      </Link>
      <ConfirmDialog
        triggerVariant="destructive"
        triggerSize="sm"
        triggerClassName="min-h-11 sm:min-h-9"
        trigger={<><X aria-hidden="true" />Reddet<span className="sr-only">: {name}</span></>}
        title="Öneri reddedilsin mi?"
        description={`“${name}” yayınlanmayacak ve öneren üyeye gerekçeyle bildirim gidecek.`}
        confirmLabel="Reddet"
        destructive
        triggerDisabled={busy}
        onBusyChange={setBusy}
        action={rejectSuggestionAction}
        fields={{ id }}
        reason={{ name: "note", label: "Not", maxLength: 500, placeholder: "Yalnızca denetim kaydında görünür." }}
      >
        <RejectFields nearby={nearby} />
      </ConfirmDialog>
    </div>
  )
}

/** Haritayı isteğe bağlı açar: sayfada 20 harita bağlamı birden açılmasın. */
export function LocationPreview({ id, lat, lng }: { id: string; lat: number; lng: number }) {
  const { openMap, setOpenMap } = useContext(Shared)
  const open = openMap === id
  if (!open)
    return (
      <button type="button" onClick={() => setOpenMap(id)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-[0.9375rem] font-medium hover:bg-muted">
        <MapPin className="size-4" aria-hidden="true" />
        Haritada göster
        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          {lat.toFixed(4)}, {lng.toFixed(4)}
        </span>
      </button>
    )
  return <LocationPicker readOnly defaultLat={lat} defaultLng={lng} mapClassName="h-48" />
}
