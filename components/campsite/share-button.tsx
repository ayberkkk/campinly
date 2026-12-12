"use client"

import { useState } from "react"
import { Check, Share2 } from "lucide-react"

import { cn } from "@/lib/utils"

/** Paylaş: destekleyen cihazda sistem paylaşım sayfası, yoksa bağlantıyı panoya kopyalar. */
export function ShareButton({ title, className }: { title: string; className?: string }) {
  const [done, setDone] = useState(false)
  async function share() {
    const url = window.location.href.split("#")[0]
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title, url })
        return
      }
      await navigator.clipboard.writeText(url)
      setDone(true)
      setTimeout(() => setDone(false), 1800)
    } catch {
      // paylaşım iptal edildi ya da pano yok; sessizce geç
    }
  }
  return (
    <button
      type="button"
      onClick={share}
      className={cn(
        "flex h-12 min-w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-1 text-xs leading-none font-medium text-muted-foreground outline-none transition-[background-color,transform,translate,scale] duration-150 ease-out-strong focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-95 active:bg-muted",
        className
      )}
    >
      {done ? <Check aria-hidden="true" className="size-5 text-primary" /> : <Share2 aria-hidden="true" className="size-5" />}
      <span aria-live="polite">{done ? "Kopyalandı" : "Paylaş"}</span>
    </button>
  )
}
