"use client"

import { ExternalLink, Share2 } from "lucide-react"
import { toast } from "sonner"

const chip =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full border bg-background px-4 text-[0.9375rem] font-semibold text-primary outline-none transition-[background-color,scale] duration-150 ease-out-strong hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97]"

/** Gerçek yol tarifi (Google Haritalar) ve rota bağlantısını paylaşma. */
export function ShareActions({ title, mapsUrl, waypoints, overnight }: { title: string; mapsUrl: string; waypoints: number; overnight: number }) {
  const share = async () => {
    const url = window.location.href
    if (navigator.share) {
      try {
        await navigator.share({ title, url })
        return
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      toast.success("Bağlantı kopyalandı")
    } catch {
      toast.error("Bağlantı kopyalanamadı. Adres çubuğundan kopyalayabilirsin.")
    }
  }
  return (
    <div className="mt-4">
      <div className="flex flex-wrap gap-2">
        <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className={chip}>
          Google Haritalar&apos;da aç
          <ExternalLink aria-hidden="true" className="size-4" />
          <span className="sr-only"> (yeni sekmede)</span>
        </a>
        <button type="button" onClick={share} className={chip}>
          <Share2 aria-hidden="true" className="size-4" />
          Paylaş
        </button>
      </div>
      <p className="mt-1.5 text-[0.8125rem] text-muted-foreground">
        Gerçek kara yolu rotası Google&apos;da açılır{overnight ? `; ${overnight} gece durağı ara durak olarak eklenir` : ""}.
        {waypoints > 3 ? " Mobil tarayıcıda Google ara durakların en çok 3'ünü gösterebilir." : ""}
      </p>
    </div>
  )
}
