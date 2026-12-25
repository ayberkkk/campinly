"use client"

import { useEffect, useRef, useState } from "react"
import { LoaderCircle, LocateFixed } from "lucide-react"

import { provinceAtAction } from "@/components/route/map-actions"

type Found = { slug: string; name: string }

/**
 * Tarayıcı konumundan il bulur. Konum yaklaşık 1 km'ye yuvarlanıp gönderilir, saklanmaz.
 * `stamp`: formun şu anki hali; istek sürerken form, adres ya da sayfa değişirse geç gelen yanıt yok sayılır.
 */
export function LocateButton({ stamp, onFound, onError }: { stamp: string; onFound: (province: Found) => void; onError: (message: string | null) => void }) {
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  const latest = useRef({ stamp, onFound, onError })
  useEffect(() => {
    latest.current = { stamp, onFound, onError }
  })
  // Bileşen kaldırılınca ya da gizlenince (Activity) eski istekler geçersizleşir
  const epoch = useRef(0)
  useEffect(
    () => () => {
      epoch.current++
      setBusy(false)
    },
    [],
  )

  const locate = () => {
    if (busy) return
    onError(null)
    if (!("geolocation" in navigator)) return onError("Tarayıcın konum paylaşımını desteklemiyor. İli listeden seç.")
    setBusy(true)
    const start = { stamp: latest.current.stamp, url: window.location.href, epoch: ++epoch.current }
    const stale = () => {
      // getClientRects boşsa düğme görünmüyor (ör. dar ekranda form kapatıldı)
      const old =
        epoch.current !== start.epoch || latest.current.stamp !== start.stamp || window.location.href !== start.url || !ref.current?.getClientRects().length
      if (old) setBusy(false)
      return old
    }
    const fail = (message: string) => {
      setBusy(false)
      latest.current.onError(message)
    }
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        if (stale()) return
        const round = (n: number) => Math.round(n * 100) / 100
        try {
          const r = await provinceAtAction({ lat: round(coords.latitude), lng: round(coords.longitude) })
          if (stale()) return
          if (!r.ok) return fail(r.reason === "outside" ? "Konumun Türkiye dışında görünüyor. Başlangıç ilini listeden seç." : r.message)
          setBusy(false)
          latest.current.onFound({ slug: r.slug, name: r.name })
        } catch {
          if (!stale()) fail("Bağlantı kurulamadı. Birazdan tekrar dene.")
        }
      },
      (err) => {
        if (stale()) return
        fail(
          err.code === err.PERMISSION_DENIED
            ? "Konum izni verilmedi. İli listeden seçebilir ya da tarayıcı ayarlarından izin verebilirsin."
            : "Konumun şu an alınamadı. Birazdan tekrar dene ya da ili listeden seç.",
        )
      },
      { timeout: 10_000, maximumAge: 300_000 },
    )
  }

  return (
    // aria-disabled: düğme beklerken odağını kaybetmesin
    <button
      ref={ref}
      type="button"
      onClick={locate}
      aria-disabled={busy || undefined}
      className="-my-3 inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-primary outline-none transition-[background-color] duration-150 ease-out-strong hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 aria-disabled:cursor-wait"
    >
      {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /> : <LocateFixed aria-hidden="true" className="size-4" />}
      {busy ? "Konum alınıyor" : "Konumumdan başla"}
    </button>
  )
}
