"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { GitMerge } from "lucide-react"

import { ConfirmDialog } from "@/components/admin/confirm-dialog"
import { mergeCampsitesAction } from "@/lib/actions/admin"
import { cn } from "@/lib/utils"

type Side = { id: string; displayName: string; slug: string; status: string }

/** Kalacak kampı seç, boş alanları doldurma seçeneği, onay diyaloğu. Kaynak kayıt `MERGED` olur ve adresi kalana yönlenir. */
export function MergeForm({ a, b }: { a: Side; b: Side }) {
  const router = useRouter()
  // Kalacak kayıt yayında olmalı: geçerli yön varsayılan seçilir
  const canKeep = { a: a.status === "PUBLISHED", b: b.status === "PUBLISHED" }
  const [keep, setKeep] = useState<"a" | "b">(canKeep.a ? "a" : "b")
  const [fill, setFill] = useState(true)
  const kept = keep === "a" ? a : b
  const dropped = keep === "a" ? b : a
  return (
    <div className="flex flex-col gap-5">
      <fieldset>
        <legend className="mb-2 text-[0.9375rem] font-medium">Hangi kayıt kalsın?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {([["a", a], ["b", b]] as const).map(([k, s]) => (
            <label key={k} className={cn("flex min-h-14 items-start gap-3 rounded-lg border bg-card p-3 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50", canKeep[k] ? "cursor-pointer" : "opacity-60", keep === k && "border-primary bg-accent/50")}>
              <input type="radio" name="keep" checked={keep === k} disabled={!canKeep[k]} onChange={() => setKeep(k)} className="mt-1 size-5 shrink-0 cursor-pointer accent-primary" />
              <span className="min-w-0">
                <span className="block font-medium break-words">{s.displayName}</span>
                <span className="block font-mono text-xs text-muted-foreground">{s.slug}</span>
                {!canKeep[k] ? <span className="mt-1 block text-sm">Yayında olmayan kayıt kalamaz; önce yayınla.</span> : null}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 text-[0.9375rem]">
        <input type="checkbox" checked={fill} onChange={(e) => setFill(e.currentTarget.checked)} className="mt-0.5 size-5 shrink-0 cursor-pointer accent-primary" />
        <span>
          Kalacak kayıttaki boş alanları diğerinden doldur
          <span className="block text-sm text-muted-foreground">Kilitli alanlar ezilmez.</span>
        </span>
      </label>
      <div>
        <ConfirmDialog
          triggerVariant="default"
          triggerSize="lg"
          trigger={<><GitMerge aria-hidden="true" />Birleştir</>}
          title="Kamp alanları birleştirilsin mi?"
          description={`“${dropped.displayName}”, “${kept.displayName}” içine birleşecek: yorumlar, fotoğraflar, favoriler, kamp yaptım kayıtları ve forum etiketleri taşınacak. Aynı üyenin iki yorumu varsa yenisi kalır. “${dropped.displayName}” yayından kalkacak ve adresi “${kept.displayName}” sayfasına yönlenecek.`}
          confirmLabel="Birleştir"
          destructive
          irreversible
          action={mergeCampsitesAction}
          onSuccess={() => router.push(`/admin/kamplar/${kept.id}`)}
          fields={{ keepId: kept.id, dropId: dropped.id, fillEmpty: fill ? "true" : "false" }}
        />
      </div>
    </div>
  )
}
