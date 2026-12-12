"use client"

import { useState } from "react"
import { Check, Copy } from "lucide-react"

import { cn } from "@/lib/utils"

/** Koordinatı panoya kopyalar (ondalık biçim: haritalara yapıştırmak için). */
export function CopyCoords({ value, className }: { value: string; className?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setDone(true)
          setTimeout(() => setDone(false), 1800)
        } catch {
          // pano yoksa sessizce geç; koordinat zaten ekranda
        }
      }}
      className={cn(
        "inline-flex h-11 items-center gap-2 rounded-lg px-3 text-[0.9375rem] font-semibold text-primary outline-none transition-[background-color,transform,translate,scale] duration-150 ease-out-strong hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.96] active:bg-accent",
        className
      )}
    >
      {done ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
      <span className="grid">
        <span aria-hidden="true" className="invisible [grid-area:1/1]">Koordinatı kopyala</span>
        <span aria-live="polite" className="[grid-area:1/1]">{done ? "Kopyalandı" : "Koordinatı kopyala"}</span>
      </span>
    </button>
  )
}
