"use client"

import { useEffect, useId, useRef, useState } from "react"
import { ExternalLink, Loader2, Star } from "lucide-react"

import { Button } from "@/components/ui/button"

type Review = { authorName: string; authorUrl: string | null; authorPhotoUrl: string | null; rating: number; relativeTime: string; text: string }
type Details = { rating: number | null; ratingCount: number; mapsUrl: string | null; reviews: Review[] }
type State = { s: "idle" } | { s: "loading" } | { s: "error"; msg: string } | { s: "empty" } | { s: "ok"; d: Details }

const ERR_DEFAULT = "Şu an gösterilemiyor."
const ERR_RATE = "Çok sık denedin, biraz sonra tekrar dene."

const COLLAPSE_AT = 280

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`5 üzerinden ${value.toLocaleString("tr-TR")}`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} aria-hidden="true" className={`size-4 ${i <= Math.round(value) ? "fill-ember text-ember" : "text-muted-foreground/40"}`} />
      ))}
    </span>
  )
}

function ReviewItem({ r }: { r: Review }) {
  const [open, setOpen] = useState(false)
  const long = r.text.length > COLLAPSE_AT
  const id = useId()
  return (
    <li className="rounded-2xl border bg-card p-4">
      <div className="flex items-center gap-3">
        {r.authorPhotoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Google yazar fotoğrafı; kendi alan adından, yeniden boyutlandırılmaz
          <img src={r.authorPhotoUrl} alt="" width={36} height={36} loading="lazy" referrerPolicy="no-referrer" className="size-9 rounded-full object-cover" />
        ) : null}
        <div className="min-w-0">
          {r.authorUrl ? (
            <a href={r.authorUrl} target="_blank" rel="noopener noreferrer" className="prose-link font-semibold">
              {r.authorName}
              <span className="sr-only"> (Google profili, yeni sekmede açılır)</span>
            </a>
          ) : (
            <span className="font-semibold">{r.authorName}</span>
          )}
          <div className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            <Stars value={r.rating} />
            {r.relativeTime ? <span>{r.relativeTime}</span> : null}
          </div>
        </div>
      </div>
      <p id={id} className={`mt-3 max-w-[68ch] whitespace-pre-line ${long && !open ? "line-clamp-4" : ""}`}>
        {r.text}
      </p>
      {long ? (
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={id} className="prose-link mt-1 inline-flex min-h-11 items-center">
          {open ? "Daha az göster" : "Devamını oku"}
        </button>
      ) : null}
    </li>
  )
}

export function GoogleBoxClient({ campsiteId }: { campsiteId: string }) {
  const [st, setSt] = useState<State>({ s: "idle" })
  const resultRef = useRef<HTMLDivElement>(null)

  async function load() {
    setSt({ s: "loading" })
    try {
      const res = await fetch(`/api/google-places/${encodeURIComponent(campsiteId)}`, { cache: "no-store" })
      if (res.status === 204) return setSt({ s: "empty" })
      if (res.status === 429) return setSt({ s: "error", msg: ERR_RATE })
      if (!res.ok) return setSt({ s: "error", msg: ERR_DEFAULT })
      setSt({ s: "ok", d: (await res.json()) as Details })
    } catch {
      setSt({ s: "error", msg: ERR_DEFAULT })
    }
  }

  // Düğme başarıda kaldırıldığı için odağı sonuç alanına taşı.
  useEffect(() => {
    if (st.s === "ok") resultRef.current?.focus()
  }, [st.s])

  let announce = ""
  if (st.s === "loading") announce = "Yükleniyor…"
  else if (st.s === "error") announce = st.msg
  else if (st.s === "empty") announce = "Bu kamp için Google bilgisi yok."
  else if (st.s === "ok") announce = st.d.reviews.length > 0 ? `${st.d.reviews.length} Google yorumu yüklendi` : "Google bilgisi yüklendi"

  return (
    <>
      <div aria-live="polite" className="sr-only">
        {announce}
      </div>
      {renderBody()}
    </>
  )

  function renderBody() {
    if (st.s === "idle" || st.s === "loading")
      return (
        <div className="rounded-2xl border border-dashed p-5">
          <p className="max-w-[56ch] text-muted-foreground">Google Haritalar&apos;daki puan ve yorumlar, sen istediğinde Google&apos;dan getirilir. Campinly puanına dahil edilmez.</p>
          <Button type="button" variant="outline" className="mt-3 min-h-11" onClick={load} disabled={st.s === "loading"} aria-busy={st.s === "loading"}>
            {st.s === "loading" ? <Loader2 aria-hidden="true" className="animate-spin" data-icon="inline-start" /> : null}
            Google yorumlarını göster
          </Button>
        </div>
      )

    if (st.s === "empty")
      return (
        <div className="rounded-2xl border border-dashed p-5">
          <p className="text-muted-foreground">Bu kamp için Google bilgisi yok.</p>
        </div>
      )

    if (st.s === "error")
      return (
        <div className="rounded-2xl border border-dashed p-5">
          <p className="text-muted-foreground">{st.msg}</p>
          <Button type="button" variant="outline" className="mt-3 min-h-11" onClick={load}>
            Tekrar dene
          </Button>
        </div>
      )

    const d = st.d
    return (
      <div ref={resultRef} tabIndex={-1} className="rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-offset-4 focus-visible:ring-offset-background">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {d.rating !== null ? (
            <>
              <span className="font-display text-2xl font-semibold tabular-nums">{d.rating.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}</span>
              <Stars value={d.rating} />
              <span className="text-sm text-muted-foreground tabular-nums">{d.ratingCount.toLocaleString("tr-TR")} Google değerlendirmesi</span>
            </>
          ) : (
            <span className="text-muted-foreground">Google&apos;da henüz puan yok.</span>
          )}
        </p>
        {d.reviews.length > 0 ? (
          <ul className="mt-4 flex flex-col gap-3">
            {d.reviews.map((r, i) => (
              <ReviewItem key={`${r.authorName}-${i}`} r={r} />
            ))}
          </ul>
        ) : null}
        <p className="mt-3 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
          <span>Kaynak: Google Haritalar</span>
          {d.mapsUrl ? (
            <a href={d.mapsUrl} target="_blank" rel="noopener noreferrer" className="prose-link inline-flex min-h-11 items-center gap-1">
              Google&apos;da tüm yorumları gör
              <ExternalLink aria-hidden="true" className="size-3.5" />
              <span className="sr-only"> (yeni sekmede açılır)</span>
            </a>
          ) : null}
        </p>
      </div>
    )
  }
}
