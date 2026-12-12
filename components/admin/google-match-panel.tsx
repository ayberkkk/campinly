"use client"

import { useState, useTransition } from "react"
import { Loader2, Search } from "lucide-react"

import { ActionButton } from "@/components/admin/action-button"
import { Button } from "@/components/ui/button"
import { searchGoogleCandidatesAction, setGooglePlaceAction, type GoogleCandidatesResult } from "@/lib/actions/admin"

const fmtDist = (m: number) => (m < 1000 ? `${m} m` : `${(m / 1000).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} km`)

/**
 * Google eşleştirme (yalnızca admin). "Adayları getir" bir Text Search çağrısıdır ve günlük limitten düşer;
 * seçilen adayın yalnızca yer kimliği saklanır. Kapalıyken (bayrak/anahtar yok) arama düğmesi çıkmaz.
 */
export function GoogleMatchPanel({ id, enabled, placeId, checkedAt }: { id: string; enabled: boolean; placeId: string | null; checkedAt: string | null }) {
  const [res, setRes] = useState<GoogleCandidatesResult | null>(null)
  const [pending, start] = useTransition()

  return (
    <div className="flex flex-col gap-3 text-sm">
      {placeId ? (
        <div>
          <p className="text-muted-foreground">Eşleşmiş yer kimliği</p>
          <p className="font-mono text-xs break-all">{placeId}</p>
          {checkedAt ? <p className="mt-1 text-muted-foreground">Son eşleştirme: {new Date(checkedAt).toLocaleDateString("tr-TR")}</p> : null}
          <ActionButton action={setGooglePlaceAction} fields={{ id, placeId: "" }} size="sm" className="mt-2 min-h-11 sm:min-h-9">
            Eşleşmeyi kaldır
          </ActionButton>
        </div>
      ) : (
        <p className="text-muted-foreground">Bu kamp Google ile eşleşmemiş; sitede Google kutusu görünmez.</p>
      )}

      {enabled ? (
        <>
          <Button type="button" variant="outline" className="min-h-11 self-start sm:min-h-9" disabled={pending} aria-busy={pending} onClick={() => start(async () => setRes(await searchGoogleCandidatesAction(id)))}>
            {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Search aria-hidden="true" />}
            Adayları getir
          </Button>
          <p className="text-xs text-muted-foreground">Her arama günlük Google limitinden bir çağrı düşer.</p>
          <div aria-live="polite">
            {res && !res.ok ? <p className="text-destructive">{res.message}</p> : null}
            {res?.ok && res.candidates.length === 0 ? <p className="text-muted-foreground">Aday bulunamadı.</p> : null}
            {res?.ok && res.candidates.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {res.candidates.map((c) => (
                  <li key={c.placeId} className="rounded-lg border p-2.5">
                    <p className="font-semibold">{c.name}</p>
                    {c.address ? <p className="text-muted-foreground">{c.address}</p> : null}
                    <p className="text-xs text-muted-foreground tabular-nums">Kampa uzaklık: {fmtDist(c.distanceM)}</p>
                    {c.current ? (
                      <p className="mt-1 text-xs font-semibold text-primary">Şu an eşleşmiş</p>
                    ) : (
                      <ActionButton action={setGooglePlaceAction} fields={{ id, placeId: c.placeId }} size="sm" variant="default" className="mt-2 min-h-11 sm:min-h-9">
                        Bunu eşleştir<span className="sr-only">: {c.name}</span>
                      </ActionButton>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">Google kutusu kapalı (GOOGLE_PLACES_ENABLED + API anahtarı gerekir).</p>
      )}
    </div>
  )
}
