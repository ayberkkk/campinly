"use client"

import Link from "next/link"
import { useId, useState } from "react"
import { CircleCheck, X } from "lucide-react"

import { ActionButton } from "@/components/admin/action-button"
import { ConfirmDialog } from "@/components/admin/confirm-dialog"
import { CONTROL_CLASS } from "@/components/admin/form-bits"
import { Button } from "@/components/ui/button"
import { RelativeTime } from "@/components/forum/relative-time"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { approvePhotosAction, rejectPhotosAction } from "@/lib/actions/admin"
import { PHOTO_REJECT_REASONS, PHOTO_REJECT_REASON_LABEL } from "@/lib/admin-labels"
import { cn } from "@/lib/utils"

export type PhotoItem = {
  id: string
  thumbUrl: string
  largeUrl: string
  width: number
  height: number
  caption: string | null
  createdAt: string
  campsite: { slug: string; name: string; province: string | null } | null
  topic: { title: string; href: string } | null
  uploader: { id: string; username: string; displayName: string } | null
}

const nameOf = (p: PhotoItem) => p.campsite?.name ?? p.topic?.title

function RejectReason() {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[0.9375rem] font-medium">
        Gerekçe <span className="font-normal text-muted-foreground">(yükleyene bildirim olarak gider)</span>
      </label>
      <select id={id} name="reason" required defaultValue="" className={CONTROL_CLASS}>
        <option value="" disabled>
          Seç…
        </option>
        {PHOTO_REJECT_REASONS.map((r) => (
          <option key={r} value={r}>
            {PHOTO_REJECT_REASON_LABEL[r]}
          </option>
        ))}
      </select>
    </div>
  )
}

function RejectButton({ ids, label, size = "sm", className, busy, onBusyChange }: { ids: string[]; label: string; size?: "sm" | "default"; className?: string; busy: boolean; onBusyChange: (b: boolean) => void }) {
  const n = ids.length
  return (
    <ConfirmDialog
      triggerVariant="destructive"
      triggerSize={size}
      triggerClassName={className}
      trigger={<><X aria-hidden="true" />{label}</>}
      title={n === 1 ? "Fotoğraf reddedilsin mi?" : `${n} fotoğraf reddedilsin mi?`}
      description={`${n === 1 ? "Fotoğraf" : "Fotoğraflar"} silinecek ve yükleyene gerekçeyle bildirim gidecek.`}
      confirmLabel="Reddet"
      destructive
      irreversible
      triggerDisabled={busy}
      onBusyChange={onBusyChange}
      action={rejectPhotosAction}
      fields={{ ids }}
    >
      <RejectReason />
    </ConfirmDialog>
  )
}

/** Onay bekleyen fotoğraf ızgarası: tekli ve çoklu seçimle toplu onay/red; küçük görsele tıklayınca büyük önizleme. */
export function PhotoReviewGrid({ items }: { items: PhotoItem[] }) {
  const [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const ids = items.map((i) => i.id)
  const picked = ids.filter((id) => selected.has(id))
  const allSelected = picked.length === ids.length && ids.length > 0

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s)
      if (!next.delete(id)) next.add(id)
      return next
    })

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-[0.9375rem] font-medium">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={() => setSelected(allSelected ? new Set() : new Set(ids))}
            className="size-5 cursor-pointer accent-primary"
          />
          Bu sayfadakilerin hepsini seç
        </label>
        <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
          {picked.length > 0 ? `${picked.length} seçili` : `${items.length} fotoğraf`}
        </p>
        {picked.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <ConfirmDialog
              triggerVariant="default"
              trigger={<><CircleCheck aria-hidden="true" />{picked.length} fotoğrafı onayla</>}
              title={`${picked.length} fotoğraf onaylansın mı?`}
              description="Fotoğraflar kamp sayfalarında ve forum iletilerinde yayınlanacak; yükleyenin rozetleri yeniden hesaplanacak."
              confirmLabel="Onayla"
              triggerDisabled={busy}
              onBusyChange={setBusy}
              action={approvePhotosAction}
              fields={{ ids: picked }}
            />
            <RejectButton ids={picked} label={`${picked.length} fotoğrafı reddet`} size="default" busy={busy} onBusyChange={setBusy} />
          </div>
        ) : null}
      </div>

      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((p) => {
          const on = selected.has(p.id)
          return (
            <li key={p.id} className={cn("flex flex-col overflow-hidden rounded-xl border bg-card transition-colors", on && "border-primary ring-2 ring-primary/30")}>
              <div className="relative">
                <Dialog>
                  <DialogTrigger
                    render={<button type="button" className="block aspect-[4/3] w-full cursor-zoom-in bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset" />}
                    aria-label={`Büyüt: ${nameOf(p) ?? "fotoğraf"}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- yönetim önizlemesi */}
                    <img src={p.thumbUrl} alt={p.caption ?? `${nameOf(p) ?? "Kamp"} için yüklenen fotoğraf`} loading="lazy" className="size-full object-cover" />
                  </DialogTrigger>
                  <DialogContent showCloseButton={false} className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-4xl">
                    <DialogTitle className="pr-8 font-display text-lg font-semibold">{nameOf(p) ?? "Fotoğraf"}</DialogTitle>
                    <DialogDescription className="sr-only">Fotoğrafın büyük önizlemesi</DialogDescription>
                    <DialogClose render={<Button type="button" variant="ghost" size="icon-sm" className="absolute top-2 right-2 max-sm:size-11" aria-label="Kapat" />}>
                      <X aria-hidden="true" />
                    </DialogClose>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.largeUrl} alt={p.caption ?? "Büyük önizleme"} className="max-h-[70dvh] w-full rounded-lg object-contain" />
                  </DialogContent>
                </Dialog>
                <label className="absolute top-2 left-2 grid size-11 cursor-pointer place-items-center rounded-lg bg-background/95 shadow-sm has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50">
                  <input type="checkbox" checked={on} onChange={() => toggle(p.id)} className="size-5 cursor-pointer accent-primary" />
                  <span className="sr-only">Seç: {nameOf(p) ?? "fotoğraf"}</span>
                </label>
              </div>
              <div className="flex flex-1 flex-col gap-1 p-4">
                {p.campsite ? (
                  <Link href={`/kamp/${p.campsite.slug}`} target="_blank" className="font-medium text-primary underline-offset-2 hover:underline">
                    {p.campsite.name}
                    {p.campsite.province ? <span className="font-normal text-muted-foreground"> · {p.campsite.province}</span> : null}
                  </Link>
                ) : p.topic ? (
                  <Link href={p.topic.href} className="font-medium break-words text-primary underline-offset-2 hover:underline">
                    <span className="font-normal text-muted-foreground">Forum: </span>
                    {p.topic.title}
                  </Link>
                ) : (
                  <p className="text-muted-foreground">Kamp alanı bulunamadı</p>
                )}
                {p.caption ? <p className="text-[0.9375rem] break-words">{p.caption}</p> : <p className="text-sm text-muted-foreground">Açıklama yok</p>}
                <p className="text-sm text-muted-foreground tabular-nums">
                  {p.uploader ? (
                    <Link href={`/admin/kullanicilar/${p.uploader.id}`} className="font-medium text-foreground underline underline-offset-2">
                      @{p.uploader.username}
                    </Link>
                  ) : (
                    "Silinmiş üye"
                  )}
                  {" · "}
                  {p.width}×{p.height} · <RelativeTime iso={p.createdAt} withTime />
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <ActionButton action={approvePhotosAction} fields={{ ids: [p.id] }} variant="default" size="sm" disabled={busy} onBusyChange={setBusy} className="min-h-11 sm:min-h-9">
                    <CircleCheck aria-hidden="true" />
                    Onayla
                  </ActionButton>
                  <RejectButton ids={[p.id]} label="Reddet" className="min-h-11 sm:min-h-9" busy={busy} onBusyChange={setBusy} />
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

